import type {Product} from "../products";
import {isPhotoImportHint,photoMatchScore} from "./photo-recommend.ts";
import {normalize,parseCriteria,searchArtworks} from "../concierge/search.ts";
export type CustomerPreference={id:string;email:string;first_name:string;last_name:string;country:string;purchase_hints:string[];source_rows:number;needs_review:boolean;consent_status:"unknown"|"declined"|"opted_in"};
const types=[
 ["paintings",/\b(peintures?|tableaux?|paintings?|huile|oil)\b/],
 ["drawings",/\b(dessins?|drawings?|aquarelles?|watercolou?rs?|pastels?|sketch)\b/],
 ["prints",/\b(estampes?|gravures?|prints?|lithograph\w*|engravings?|etchings?)\b/],
 ["photography",/\b(photos?|photograph\w*|cdv|daguerre?otypes?)\b/]
] as const;
const subjects=[
 ["Religious",/\b(religieu\w*|religious|vierge|madonna|christ|icone|icon)\b/],
 ["Marine",/\b(marine|marines|maritime|seascape|navire|voilier)\b/],
 ["Landscape",/\b(paysage|paysages|landscape|campagne)\b/],
 ["Portrait",/\b(portraits?|portraiture)\b/],
 ["Still life",/\b(nature morte|still life)\b/],
 ["Botanical",/\b(fleurs?|flowers?|botani\w*|floral)\b/],
 ["Nude",/\b(nu|nue|nus|nues|nude|nudes|academie)\b/],
 ["Animals",/\b(animaux|animalier\w*|animals?)\b/],
 ["Japanese",/\b(japan|japon|japonais\w*|japanese|ukiyo)\b/],
 ["Orientalist",/\b(orientalis\w*|orientalist)\b/],
 ["Brittany",/\b(bretagne|brittany|breton\w*)\b/],
 ["Egypt",/\b(egypte|egypt|egyptien\w*)\b/],
 ["Abstract",/\b(abstrait|abstraction|abstract)\b/]
] as const;
function periodFits(work:Product,hint:string){
 const h=normalize(hint),w=normalize([work.name,...work.collection].join(" "));
 if(/\b(modern\w*|contemporain\w*)\b/.test(h))return /\b(modern\w*|contempor\w*|20th|21st|xx|xxi|19[5-9]\d|20[0-9]\d)\b/.test(w);
 if(/\b(xix\w*|19th|19e|19eme)\b/.test(h))return /\b(19th|xix\w*|19e|18\d{2})\b/.test(w);
 if(/\b(xviii\w*|18th|18e|18eme)\b/.test(h))return /\b(18th|xviii\w*|18e|17\d{2})\b/.test(w);
 return true;
}
const terms:Record<string,RegExp>={Japanese:/\b(japan\w*|japon\w*|ukiyo|geisha|hiroshige|hokusai)\b/,Orientalist:/\b(orientalis\w*)\b/,Brittany:/\b(brittany|bretagne|breton\w*)\b/,Egypt:/\b(egypt\w*|egypte)\b/,Abstract:/\b(abstrac\w*|abstrait\w*)\b/};
export function purchaseCriteria(hint:string){
 if(isPhotoImportHint(hint))return [{type:"photography",theme:"",hint}];
 const h=normalize(hint);
 const found=types.filter(([,rx])=>rx.test(h)).map(([type])=>type);
 const themes=subjects.filter(([,rx])=>rx.test(h)).map(([label])=>label);
 // Unknown collectibles and unspecific historical records are not art preferences.
 if(!found.length&&!themes.length)return [];
 return (found.length?found:[""]).flatMap(type=>(themes.length?themes:[""]).map(theme=>({type,theme,hint})));
}
export function customerRecommendations(products:Product[],hints:string[],limit=6){
 const candidates=new Map<string,{work:Product;reasons:Set<string>;score:number}>();
 for(const hint of new Set(hints)){
  if(isPhotoImportHint(hint)){
   for(const work of products){
    if(!periodFits(work,hint)||!work.visible||work.inventory<=0||!work.imageUrls.length||!(work.price>0)||!Number.isFinite(work.price))continue;
    const score=photoMatchScore(work,hint);if(!score)continue;
    const existing=candidates.get(work.id)||{work,reasons:new Set<string>(),score:0};
    existing.reasons.add(hint);existing.score+=score;candidates.set(work.id,existing);
   }
   continue;
  }
  for(const {type,theme} of purchaseCriteria(hint)){
   const special=terms[theme];
   const criteria=parseCriteria(special?"":theme,type,"");
   const matches=special?(type?searchArtworks(products,criteria):products).filter(p=>special.test(normalize([p.name,...p.collection,p.description].join(" ")))):searchArtworks(products,criteria);
   for(const work of matches){
    if(!periodFits(work,hint)||!work.visible||work.inventory<=0||!work.imageUrls.length||!(work.price>0)||!Number.isFinite(work.price))continue;
    const existing=candidates.get(work.id)||{work,reasons:new Set<string>(),score:0};
    if(!existing.reasons.has(hint)){existing.reasons.add(hint);existing.score+=theme?8:2;}
    candidates.set(work.id,existing);
   }
  }
 }
 return [...candidates.values()].sort((a,b)=>b.score-a.score||a.work.name.localeCompare(b.work.name)||a.work.id.localeCompare(b.work.id)).slice(0,Math.max(0,Math.min(limit,12))).map(({work,reasons,score})=>({work,reasons:[...reasons],score}));
}
