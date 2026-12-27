import {validProductId,stockReference,validateStockRow,type StockRecord} from "./verified-stock.ts";
const CHANNELS=["ebay","etsy","poykee"] as const;
type Channel=typeof CHANNELS[number];
type ListingStatus="active"|"sold"|"reserved"|"inactive"|"unknown";
type Mapping={channel:Channel;listing_id:string;stock_ref:string;product_id:string};
type Observation={channel:Channel;listing_id:string;status:ListingStatus;observed_at:string;evidence_ref:string};
export type ReconciliationRow={stock_ref:string;product_id:string;location:"FR"|"IL";local_status:string;decision:"review"|"block"|"clear";reasons:string[];listings:{channel:Channel;listing_id:string;status:string}[]};
export type ReconciliationReport={rows:ReconciliationRow[];issues:string[];counts:{review:number;block:number;clear:number}};
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const validChannel=(v:unknown):v is Channel=>typeof v==="string"&&CHANNELS.includes(v as Channel);
const nonempty=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const listingId=(v:unknown):v is string=>nonempty(v,100)&&/^[A-Za-z0-9_:-]+$/.test(v);
const key=(v:{channel:Channel;listing_id:string})=>v.channel+":"+v.listing_id;
const OBS_STATUS=["active","sold","reserved","inactive","unknown"];
function parseMapping(v:unknown):Mapping|null{
  if(!exact(v,["channel","listing_id","stock_ref","product_id"])||!validChannel(v.channel)||!listingId(v.listing_id)||!stockReference(v.stock_ref)||!validProductId(v.product_id))return null;
  return {channel:v.channel,listing_id:v.listing_id,stock_ref:stockReference(v.stock_ref),product_id:v.product_id};
}
function parseObservation(v:unknown,now:Date):Observation|null{
  if(!exact(v,["channel","listing_id","status","observed_at","evidence_ref"])||!validChannel(v.channel)||!listingId(v.listing_id)||typeof v.status!=="string"||!OBS_STATUS.includes(v.status)||!nonempty(v.evidence_ref,300))return null;
  // Reuse the registry's strict ISO/calendar parser instead of permissive Date.parse.
  const checked=validateStockRow({stock_ref:"OBS",product_id:null,location:"FR",status:"unverified",checked_at:v.observed_at,first_verified_at:null,catalog_linked_at:null,evidence_ref:v.evidence_ref},now);
  if(!checked)return null;
  return {channel:v.channel,listing_id:v.listing_id,status:v.status as ListingStatus,observed_at:checked.checked_at,evidence_ref:v.evidence_ref};
}
// Read-only preview of explicit, independently verified mappings and exported
// listing observations. Missing/inactive does NOT mean sold. No title matching,
// updates, credential access or inference of unobserved marketplace coverage.
export function reconcileChannels(input:unknown,now:Date):ReconciliationReport{
  if(!exact(input,["registry","mappings","observations"])||![input.registry,input.mappings,input.observations].every(x=>Array.isArray(x)&&x.length<=50000)||!Number.isFinite(now.getTime()))throw new Error("Invalid reconciliation file.");
  const registry=input.registry as unknown[], mappings=input.mappings as unknown[], observations=input.observations as unknown[];
  const refs=new Map<string,StockRecord>(),ids=new Map<string,string>();
  for(const raw of registry){
    const row=validateStockRow(raw,now);
    if(!row)throw new Error("Invalid registry row; no reconciliation performed.");
    if(refs.has(row.stock_ref)||(row.product_id!==null&&ids.has(row.product_id)))throw new Error("Duplicate physical or catalogue identity; correct the registry before reviewing.");
    refs.set(row.stock_ref,row);if(row.product_id)ids.set(row.product_id,row.stock_ref);
  }
  const mapByKey=new Map<string,Mapping>(),byRef=new Map<string,Mapping[]>(),issues:string[]=[];
  for(const raw of mappings){
    const map=parseMapping(raw);
    if(!map)throw new Error("Invalid listing mapping; no reconciliation performed.");
    if(mapByKey.has(key(map)))throw new Error("Duplicate marketplace listing mapping; correct it before reviewing.");
    if(refs.get(map.stock_ref)?.product_id!==map.product_id)throw new Error("A mapping does not match the registry's exact physical/catalogue identity.");
    mapByKey.set(key(map),map);
    const list=byRef.get(map.stock_ref)??[];list.push(map);byRef.set(map.stock_ref,list);
  }
  const obs=new Map<string,Observation>();
  for(const raw of observations){
    const o=parseObservation(raw,now);
    if(!o)throw new Error("Invalid observation; no reconciliation performed.");
    if(obs.has(key(o)))throw new Error("Duplicate observations; provide one verified current observation per listing.");
    obs.set(key(o),o);
    if(!mapByKey.has(key(o)))issues.push("Unmapped observation: "+key(o)+" ("+o.status+").");
  }
  const counts={review:0,block:0,clear:0},rows:ReconciliationRow[]=[];
  const fresh=(ts:string)=>now.getTime()-Date.parse(ts)<=24*60*60*1000;
  for(const row of refs.values()){
    if(!row.product_id)continue; // Offline works stay private; no guessed publication.
    const list=byRef.get(row.stock_ref)??[],reasons:string[]=[];
    let blocked=row.status==="sold"||row.status==="reserved",uncertain=false;
    if(blocked)reasons.push("Registry is "+row.status+".");
    if(row.status==="unverified"||!fresh(row.checked_at)){uncertain=true;reasons.push("Physical verification missing or older than 24 hours.");}
    if(!list.length){uncertain=true;reasons.push("No verified listing mapping.");}
    if(!list.some(m=>m.channel==="poykee")){uncertain=true;reasons.push("No explicit Poykee listing mapping.");}
    const listings=list.map(m=>{
      const o=obs.get(key(m));
      if(!o){uncertain=true;reasons.push("Missing observation: "+key(m)+".");return {channel:m.channel,listing_id:m.listing_id,status:"missing"};}
      if(o.status==="sold"||o.status==="reserved"){blocked=true;reasons.push("Sale/reservation evidence: "+key(m)+" ("+o.status+"); verify and prevent any other sale.");}
      if(!fresh(o.observed_at)){uncertain=true;reasons.push("Stale observation: "+key(m)+".");}
      if(o.status==="unknown"||o.status==="inactive"){uncertain=true;reasons.push("Listing "+key(m)+" is "+o.status+"; this is not proof of sale or availability.");}
      return {channel:m.channel,listing_id:m.listing_id,status:o.status};
    });
    if(issues.length){uncertain=true;reasons.push("Unmapped observations exist; marketplace coverage is incomplete.");}
    const decision=blocked?"block":uncertain?"review":"clear";counts[decision]++;
    rows.push({stock_ref:row.stock_ref,product_id:row.product_id,location:row.location,local_status:row.status,decision,reasons,listings});
  }
  const priority={block:0,review:1,clear:2};
  rows.sort((a,b)=>priority[a.decision]-priority[b.decision]||a.stock_ref.localeCompare(b.stock_ref));
  return {rows,issues,counts};
}
