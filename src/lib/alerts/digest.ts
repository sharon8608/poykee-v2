import type {Product} from "../products";
import type {SavedSearch} from "../concierge/saved-search";
import {savedSearchMatches} from "../concierge/match-alerts.ts";
export type SeenState=Record<string,string[]>;
export function weekKey(now:Date){
 const d=new Date(now);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);
}
export function planDigest(products:Product[],searches:SavedSearch[],previous:SeenState){
 const baseline:SeenState={},matched=new Map<string,Product>();
 const valid=new Set(products.filter(p=>p.visible&&p.inventory>0&&p.price>0&&Number.isFinite(p.price)&&p.imageUrls.length).map(p=>p.id));
 for(const search of searches){
  const matches=savedSearchMatches(products,search).filter(p=>valid.has(p.id));
  // A new or restored search establishes its baseline silently.
  if(!Array.isArray(previous[search.id])){baseline[search.id]=matches.map(p=>p.id);continue;}
  const known=new Set(previous[search.id]);
  baseline[search.id]=[...known];
  for(const work of matches)if(!known.has(work.id))matched.set(work.id,work);
 }
 const works=[...matched.values()].slice(0,6),sentIds=new Set(works.map(p=>p.id));
 const afterSend:SeenState={};
 for(const search of searches){
  const sentForSearch=savedSearchMatches(products,search).filter(p=>sentIds.has(p.id)).map(p=>p.id);
  afterSend[search.id]=[...new Set([...(baseline[search.id]||[]),...sentForSearch])];
 }
 return {works,baseline,afterSend};
}
export function digestMessage(works:Product[],locale:"fr"|"en",token:string){
 const unsubscribe="https://poykee.com/alerts/unsubscribe?token="+encodeURIComponent(token);
 const fr=locale==="fr";
 const subject=fr?"Poykee — nouvelles œuvres correspondant à vos recherches":"Poykee — new artworks matching your saved searches";
 const text=[fr?"Voici les nouvelles correspondances de vos recherches Poykee.":"Here are new matches for your saved Poykee searches.","",...works.map(p=>p.name+" — USD "+p.price.toFixed(2)+"\nhttps://poykee.com/products/"+encodeURIComponent(p.slug)),"",fr?"Disponibilité et prix à vérifier sur la fiche.":"Check the current availability and price on the product page.",fr?"Gérer mes recherches :":"Manage saved searches:","https://poykee.com/trade/account/searches",fr?"Se désabonner :":"Unsubscribe:",unsubscribe].join("\n");
 return {subject,text,unsubscribe};
}
