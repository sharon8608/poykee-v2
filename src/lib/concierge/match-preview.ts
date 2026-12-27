import type { Product } from "../products";
import { validateSavedSearch, type SavedSearch } from "./saved-search.ts";
import { parseCriteria, searchArtworks } from "./search.ts";
import { DAY_MS, newlyLinkedOrVerifiedAt, type StockAssessment } from "./verified-stock.ts";

export type BuyerPreference=SavedSearch&{owner_id:string};
export type ConsideredMatch={owner_id:string;stock_ref:string};
type MatchWork={id:string;stockRef:string;name:string;slug:string;searchLabels:string[];matchedAt:number};
export type BuyerMatch={ownerId:string;works:MatchWork[];total:number};
const MARKER=(owner:string,ref:string)=>owner+"\0"+ref.toUpperCase();
export function buildMatchPreviews(stock:StockAssessment,preferences:BuyerPreference[],considered:ConsideredMatch[],now:Date,windowDays:number):BuyerMatch[]{
  if (![7,14,30].includes(windowDays)||!Number.isFinite(now.getTime()))throw new Error("Invalid match window");
  const since=now.getTime()-windowDays*DAY_MS, until=now.getTime();
  const current=stock.products.filter(product=>{
    const row=stock.eligible.get(product.id);
    if(!row)return false;
    const at=newlyLinkedOrVerifiedAt(row);
    return at!==null&&Number.isFinite(at)&&at>=since&&at<=until;
  });
  const reviewed=new Set(considered.map(row=>MARKER(row.owner_id,row.stock_ref)));
  const buyers=new Map<string,Map<string,MatchWork>>();
  for(const pref of preferences){
    const max=pref.max_usd_cents===null?"":(pref.max_usd_cents/100).toFixed(2);
    // Do not broaden an invalid/corrupted saved search into a match-all alert.
    if(!validateSavedSearch({label:pref.label,query:pref.query,type:pref.art_type,max}))continue;
    const criteria=parseCriteria(pref.query,pref.art_type,max);
    if(criteria.issue)continue;
    for(const product of searchArtworks(current,criteria)){
      const row=stock.eligible.get(product.id)!;
      if(reviewed.has(MARKER(pref.owner_id,row.stock_ref)))continue;
      const matches=buyers.get(pref.owner_id)||new Map<string,MatchWork>();
      const existing=matches.get(row.stock_ref);
      if(existing){
        if(!existing.searchLabels.includes(pref.label))existing.searchLabels.push(pref.label);
      }else matches.set(row.stock_ref,{id:product.id,stockRef:row.stock_ref,name:product.name,slug:product.slug,
        searchLabels:[pref.label],matchedAt:newlyLinkedOrVerifiedAt(row)!});
      buyers.set(pref.owner_id,matches);
    }
  }
  return [...buyers.entries()].map(([ownerId,items])=>{
    const works=[...items.values()].sort((a,b)=>b.matchedAt-a.matchedAt||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
    return {ownerId,total:works.length,works};
  }).sort((a,b)=>b.total-a.total||a.ownerId.localeCompare(b.ownerId));
}
export function buildPrivateMatchDraft(works:Pick<Product,"name"|"slug">[]){
  const clean=(text:string)=>Array.from(text.replace(/[\r\n\u0000-\u001f]/g," ").trim()).slice(0,120).join("");
  const items=works.slice(0,8).map((work,index)=>(index+1)+". "+clean(work.name)+"\nhttps://poykee.com/products/"+encodeURIComponent(work.slug));
  return {
    subject:"A selection of artworks for your shop",
    body:["Hello,","","I have put together a selection of works that may suit your sourcing preferences.","",...items.flatMap(item=>[item,""]),
      "If any of these are of interest, I would be happy to confirm dimensions, availability and trade pricing for you.","","Best regards,","Poykee"].join("\n"),
  };
}
