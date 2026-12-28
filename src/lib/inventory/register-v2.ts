import {checkedInventoryPage,inventoryFilters,inventoryUrl,type InventoryPage,type InventoryEntry,type InventoryOffer} from "./browse-model.ts";
export const statuses = {identified:"Identifiée, à compléter",ready:"Prête sur dossier",unidentified:"Non identifiée"} as const;
export const registerStatusFilters={needs_information:"Informations à compléter",ready:statuses.ready,unidentified:statuses.unidentified} as const;
export const registerRpcStatus=(status:string|null)=>status==="needs_information"?"identified":status;
export const availabilityLabels:Record<string,string> = {confirmed:"Vérifiée",unconfirmed:"Non vérifiée"};
export const marketplaces:Record<string,string> = {ebay:"eBay (tous comptes)",etsy:"Etsy Poykee",poykee:"Poykee"};
export const commercializationLabels = {
 potential_unlisted:"Potentiellement non publiée",
 listing_found:"Annonce ou fiche commerciale retrouvée",
 poykee_published:"Déjà publié sur Poykee",
 not_found:"Aucune annonce retrouvée",
 physical_pending:"Fiche prête · présence à confirmer",
 price_pending:"Prix unitaire à documenter",
 ready_for_handoff:"Prête pour revue commerciale",
 hold:"Vérification de commercialisation requise",
 sold:"Vente documentée",
} as const;
export type Commercialization = keyof typeof commercializationLabels;
export const stockStatusLabels={
 confirmed:"Confirmé disponible",presumed:"Présumé disponible",sold:"Vendu",to_verify:"À vérifier",
} as const;
export type StockStatus=keyof typeof stockStatusLabels;
export function registerFilters(p:Record<string,string|string[]|undefined>){
 const s=(k:string)=>typeof p[k]==="string"?p[k] as string:"";
 const gallery=s("view")==="gallery";
 const base=inventoryFilters(p);
 return {...base,limit:gallery?Math.min(100,base.limit):base.limit,view:gallery?"gallery" as const:null,folder:s("folder").trim().slice(0,160),
  status:s("status")==="identified"?"needs_information":Object.hasOwn(registerStatusFilters,s("status"))?s("status"):null,
  marketplace:Object.hasOwn(marketplaces,s("marketplace"))?s("marketplace"):null,
  availability:Object.hasOwn(availabilityLabels,s("availability"))?s("availability"):null,
  commercialization:gallery?"potential_unlisted":Object.hasOwn(commercializationLabels,s("commercialization"))?s("commercialization") as Commercialization:null,
  stockStatus:Object.hasOwn(stockStatusLabels,s("stock_status"))?s("stock_status") as StockStatus:null,
  ref:/^[A-Za-z0-9][A-Za-z0-9_. /:-]{0,119}$/.test(s("ref"))?s("ref"):null};
}
export function registerUrl(f:ReturnType<typeof registerFilters>,page:number,ref?:string|null){
 const u=new URL(inventoryUrl(f,page),"http://localhost");
 for(const k of ["folder","status","marketplace","availability","commercialization"] as const){if(f[k])u.searchParams.set(k,f[k]);}
 if(f.view)u.searchParams.set("view",f.view);
 if(f.stockStatus)u.searchParams.set("stock_status",f.stockStatus);
 if(ref)u.searchParams.set("ref",ref);
 return u.pathname+u.search;
}
type Price={price:number|string|null;currency:string|null;date:string|null;source:string|null;scope:string|null};
export type RegisterEntry=Omit<InventoryEntry,"offers">&{
 folder?:string|null;readiness?:"identified"|"ready"|"unidentified"|null;availability?:string|null;support?:string|null;signature?:string|null;condition?:string|null;can_correct?:boolean;needs_information?:boolean|null;
 stock_status?:StockStatus|null;
 physical_reference?:string|null;commercialization?:Commercialization|null;
 offers:(InventoryOffer&{prices?:Price[]})[];photos?:{url:string;source:string|null}[];
};
export function checkedRegister(input:unknown){
 const v=checkedInventoryPage(input);
 if(!v)return null;
 const p=v as Omit<InventoryPage,"rows">&{rows:RegisterEntry[]};
 const str=(x:unknown)=>x==null||typeof x==="string";
 return p.rows.every(r=>[r.folder,r.readiness,r.availability,r.support,r.signature,r.condition,r.physical_reference].every(str)&&(r.commercialization==null||Object.hasOwn(commercializationLabels,r.commercialization))&&(r.stock_status==null||Object.hasOwn(stockStatusLabels,r.stock_status))&&(r.needs_information==null||typeof r.needs_information==="boolean")&&(r.can_correct==null||typeof r.can_correct==="boolean")&&
  (r.photos==null||Array.isArray(r.photos)&&r.photos.every(e=>e&&typeof e.url==="string"&&str(e.source)))&&
  r.offers.every(o=>o.prices==null||Array.isArray(o.prices)&&o.prices.every(x=>x&&
   (str(x.price)||typeof x.price==="number"&&Number.isFinite(x.price))&&[x.currency,x.date,x.source,x.scope].every(str))))?p:null;
}
export function photoUrl(value:string,supabaseHost?:string){
 if(value.length<=20000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(value))return value;
 try {
  const u=new URL(value);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||value.length>1500)return null;
  const p=u.pathname;
  if(u.hostname==="i.ebayimg.com"&&/^\/images\/g\/[a-z0-9_~-]+\/s-l(?:140|225|300|500)\.(?:webp|png|jpg)$/i.test(p))return u.href;
  if(u.hostname==="i.etsystatic.com"&&/^\/[a-z0-9_~-]+\/r\/il\/[a-z0-9]+\/\d+\/il_[a-z0-9_.~-]+\.(?:webp|jpg|jpeg|png)$/i.test(p))return u.href;
  if(u.hostname==="static.wixstatic.com"&&/^\/media\/[a-z0-9_~.-]+(?:\/v1\/[a-z0-9_,./~-]+)?$/i.test(p))return u.href;
  if(supabaseHost&&u.hostname===supabaseHost&&/^\/storage\/v1\/object\/public\/product-images\/[a-z0-9_.,/~-]+\.(?:webp|jpg|jpeg|png)$/i.test(p)&&!p.includes(".."))return u.href;
 }catch{}
 return null;
}
