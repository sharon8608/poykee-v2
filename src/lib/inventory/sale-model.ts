export const salePath="/poykee-admin/inventory/opportunites";
export const flowLabels={all:"Toutes les œuvres",opportunity:"Candidats",uncertain:"À vérifier",commercialized:"Déjà commercialisées",sold:"Vendues (documentées)",sync_conflict:"À surveiller sur plusieurs canaux"} as const;
export const marketplaceLabels={ebay_us:"eBay USA",poykee:"Poykee",etsy:"Etsy"} as const;
export type Marketplace=keyof typeof marketplaceLabels;
export const saleChannels={global:"Vue globale",...marketplaceLabels} as const;
export const syncLabels={
 confirmed_private:"Présence confirmée dans le registre privé",
 unconfirmed:"Présence physique non confirmée",
 sale_hold:"Mise en vente en attente",
 conflict:"Conflit à vérifier avant toute vente",
} as const;
const isMarketplace=(v:unknown):v is Marketplace=>typeof v==="string"&&Object.hasOwn(marketplaceLabels,v);
export type SaleChannel=keyof typeof saleChannels;
export const candidateLabel=(channel:SaleChannel)=>channel==="global"?"Œuvres candidates":"Candidats "+saleChannels[channel];
export const channelLabels={listed:"Annonce active relevée",historical:"Annonce historique retrouvée",not_found:"Non retrouvée dans les sources"} as const;
const channel=(v:unknown):v is keyof typeof channelLabels=>typeof v==="string"&&Object.hasOwn(channelLabels,v);
type Params=Record<string,string|string[]|undefined>;
type Flow=keyof typeof flowLabels;
type PriceEvidence={price:string|number|null;currency?:string|null;source?:string|null;date?:string|null;market?:string|null;channel?:string|null};
type Draft={title:string;description?:string|null;description_source?:string|null;reference_price:string|number|null;currency?:string|null;price_source?:string|null;market:string;photo?:string|null};
export type SaleRow={ref:string;stock:"IL"|"FR";folder:string;titre:string|null;availability:"confirmed"|"unconfirmed";confirmed_at?:string|null;photo?:string|null;dimensions?:string|null;technique?:string|null;period?:string|null;sold?:boolean;eligible_channels?:Marketplace[]|null;active_channels?:Marketplace[]|null;sync_state?:keyof typeof syncLabels|null;prices?:PriceEvidence[];state:Exclude<Flow,"all">;ebay_us:keyof typeof channelLabels;poykee:keyof typeof channelLabels;etsy:keyof typeof channelLabels;draft_state:"pending_confirmation"|"prepared"|"blocked";blocked_reason?:string|null;draft?:Draft|null};

export function salesFilters(p:Params){
 const one=(k:string)=>typeof p[k]==="string"?p[k] as string:"";
 const stock=one("stock"),state=one("state"),limit=Number(one("limit")),page=one("page"),target=one("channel");
 return {channel:Object.hasOwn(saleChannels,target)?target as SaleChannel:"global" as const,country:stock==="IL"||stock==="FR"?stock:null,folder:one("folder").trim().slice(0,300),
  state:Object.hasOwn(flowLabels,state)?state as Flow:"opportunity" as const,
  size:[25,50,100].includes(limit)?limit:50,
  page:/^[1-9]\d{0,4}$/.test(page)?Math.min(Number(page),3000):1};
}
export function saleHref(f:ReturnType<typeof salesFilters>,page:number){
 const p=new URLSearchParams();
 if(f.channel!=="global")p.set("channel",f.channel);
 if(f.country)p.set("stock",f.country);
 if(f.folder)p.set("folder",f.folder);
 if(f.state!=="opportunity")p.set("state",f.state);
 if(f.size!==50)p.set("limit",String(f.size));
 if(page>1)p.set("page",String(page));
 return salePath+(p.size?"?"+p:"");
}
export const validSalePhoto=(url?:string|null)=>typeof url==="string"&&url.length<=20000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(url)?url:null;
const countKeys=["total","listed_any","poykee_not_found","ebay_us_not_found","etsy_not_found","all_not_found","unconfirmed","prepared","us_candidates","channel_candidates","multichannel_active","sold"] as const;
export type SaleCounts=Partial<Record<typeof countKeys[number],number>>;
export function validatedSaleData(input:unknown):{total:number;rows:SaleRow[];counts?:SaleCounts}|null{
 if(!input||typeof input!=="object")return null;
 const d=input as {total:number;rows:SaleRow[];counts?:SaleCounts};
 const counts=d.counts&&Object.fromEntries(countKeys.flatMap(k=>{
  const v=d.counts?.[k];return typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?[[k,v]]:[];
 }));
 const text=(v:unknown)=>v==null||typeof v==="string";
 const validChannels=(list:unknown)=>list==null||Array.isArray(list)&&list.length<=3&&list.every(isMarketplace)&&new Set(list).size===list.length;
 const val=(x:unknown)=>text(x)||typeof x==="number"&&Number.isFinite(x);
 return Number.isSafeInteger(d.total)&&d.total>=0&&Array.isArray(d.rows)&&d.rows.length<=100&&d.total>=d.rows.length&&d.rows.every(r=>
  r&&typeof r.ref==="string"&&typeof r.folder==="string"&&[r.titre,r.confirmed_at,r.photo,r.blocked_reason,r.dimensions,r.technique,r.period].every(text)&&(r.sold===undefined||typeof r.sold==="boolean")&&
  validChannels(r.eligible_channels)&&validChannels(r.active_channels)&&
  (r.sync_state==null||typeof r.sync_state==="string"&&Object.hasOwn(syncLabels,r.sync_state))&&
  (r.stock==="IL"||r.stock==="FR")&&(r.availability==="confirmed"||r.availability==="unconfirmed")&&
  ["opportunity","uncertain","commercialized","sold","sync_conflict"].includes(r.state)&&[r.ebay_us,r.poykee,r.etsy].every(channel)&&
  (r.draft_state==="pending_confirmation"||r.draft_state==="prepared"||r.draft_state==="blocked")&&
  (r.prices==null||Array.isArray(r.prices)&&r.prices.every(p=>p&&val(p.price)&&[p.currency,p.source,p.date,p.market,p.channel].every(text)))&&
  (r.draft==null||typeof r.draft.title==="string"&&typeof r.draft.market==="string"&&r.draft.market.trim().length>0&&r.draft.market.length<=80&&val(r.draft.reference_price)&&[r.draft.description,r.draft.description_source,r.draft.price_source,r.draft.currency,r.draft.photo].every(text)))?{total:d.total,rows:d.rows,counts}:null;
}
export function groupSaleRows(rows:SaleRow[]){
 const groups=new Map<string,{stock:SaleRow["stock"];folder:string;rows:SaleRow[]}>();
 for(const r of rows){
  const k=r.stock+"\u0000"+r.folder;
  if(!groups.has(k))groups.set(k,{stock:r.stock,folder:r.folder,rows:[]});
  groups.get(k)?.rows.push(r);
 }
 return Array.from(groups.values());
}
export function confirmSelection(folder:string,refs:unknown[]){
 if(!folder.trim()||folder.length>500||/[\u0000-\u001f\u007f]/.test(folder)||refs.length<1||refs.length>100||
    refs.some(r=>typeof r!=="string"||!/^[\p{L}\d][\p{L}\d_. /:-]{0,119}$/u.test(r))||new Set(refs).size!==refs.length)return null;
 return {folder,refs:refs as string[]};
}

export const canConfirmSaleRow=(r:SaleRow)=>!r.sold&&r.state!=="sold"&&r.sync_state!=="sale_hold"&&r.sync_state!=="confirmed_private"&&r.availability==="unconfirmed"&&Boolean(r.folder);

/** Only change eligible listing checkboxes within the current folder form. */
export function setDisplayedSelections(scope:Pick<HTMLFormElement,"querySelectorAll">|null,wanted:boolean){
 scope?.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="refs"]:not(:disabled)').forEach(input=>{input.checked=wanted;});
}
