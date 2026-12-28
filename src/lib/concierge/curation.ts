import type {Product} from "../products";
import {parseCriteria,searchArtworks,artTypes} from "./search.ts";
import {documentedSizeCm} from "../dimensions.ts";
import {MAX_SELECTION} from "./trade.ts";
export type CurationInput={query:string;type:string;quantity:number;totalCents:number;perCents:number|null;maxSizeCm:number|null};
function money(value:unknown):number|null{
 if(typeof value!=="string"||!/^\d{1,6}(?:\.\d{1,2})?$/.test(value.trim()))return null;
 const cents=Math.round(Number(value)*100);return cents>0&&cents<=100000000?cents:null;
}
export function parseCuration(input:Record<string,unknown>):CurationInput|null{
 const query=typeof input.q==="string"?input.q.trim().slice(0,240):"",type=typeof input.type==="string"?input.type:"";
 const quantity=typeof input.quantity==="string"&&/^\d{1,2}$/.test(input.quantity)?Number(input.quantity):NaN;
 const totalCents=money(input.total),perCents=input.per?money(input.per):null;
 const size=typeof input.size==="string"&&/^\d{1,3}(?:[.,]\d{1,2})?$/.test(input.size)?Number(input.size.replace(",","."))*(input.unit==="in"?2.54:1):null;
 if(!Number.isInteger(quantity)||quantity<1||quantity>MAX_SELECTION||!totalCents||(input.per&&!perCents)||(type&&!artTypes.some(t=>t.value===type))||(input.size&&(!size||size>1000)))return null;
 const criteria=parseCriteria(query,type,perCents?String(perCents/100):"");
 if(criteria.issue)return null;
 return {query,type,quantity,totalCents,perCents,maxSizeCm:size};
}
const cents=(p:Product)=>Math.round(p.price*100);
export function curate(products:Product[],input:CurationInput){
 const criteria=parseCriteria(input.query,input.type,String((input.perCents??input.totalCents)/100));
 const ranked=searchArtworks(products,criteria).filter(p=>{
   if(!Number.isFinite(p.price)||p.price<=0||!p.visible||p.inventory<=0||!p.imageUrls.length||cents(p)>input.totalCents)return false;
   if(input.maxSizeCm!==null){const size=documentedSizeCm(p.description);if(!size||Math.max(size.first,size.second)>input.maxSizeCm)return false;}
   return true;
 });
 const unique=[...new Map(ranked.map(p=>[p.id,p])).values()];
 // Find the maximum feasible quantity under the budget, then use relevance
 // order only when the remainder can still be filled. All arithmetic in cents.
 const cheapest=[...unique].sort((a,b)=>cents(a)-cents(b));let target=0,remainder=input.totalCents;
 for(const p of cheapest){if(target>=input.quantity||cents(p)>remainder)break;target++;remainder-=cents(p);}
 // Precompute up to 12 cheapest remaining candidates at each index.
 const suffix:Product[][]=Array.from({length:unique.length+1},()=>[]);
 for(let i=unique.length-1;i>=0;i--)suffix[i]=[unique[i],...suffix[i+1]].sort((a,b)=>cents(a)-cents(b)).slice(0,MAX_SELECTION);
 const selected:Product[]=[];let remaining=input.totalCents;
 for(let i=0;i<unique.length&&selected.length<target;i++){
   const p=unique[i],needed=target-selected.length-1;
   const tail=suffix[i+1].slice(0,needed);
   if(tail.length!==needed||cents(p)+tail.reduce((s,w)=>s+cents(w),0)>remaining)continue;
   selected.push(p);remaining-=cents(p);
 }
 return {works:selected,count:unique.length,totalCents:input.totalCents-remaining,remainingCents:remaining,requested:input.quantity};
}
