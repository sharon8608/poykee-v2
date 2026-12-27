import {parseCsv,moneyMinor,listingKey,type CatalogRecord,type Listing} from "../marketplaces/workbench.ts";

export const CHANNELS=[
  {key:"poykee",label:"Poykee"},
  {key:"oldmasterart",label:"eBay · OldMasterArt"},
  {key:"europeanheritageart",label:"eBay · EuropeanHeritageArt"},
  {key:"etsy",label:"Etsy · Poykee"},
] as const;
export type Channel=typeof CHANNELS[number]["key"];
export const ETSY_ACCOUNT="41337360";
export const MAX_IMPORT_BYTES=3_500_000;
export type Status="unverified"|"available"|"reserved"|"sold";
export type Observation={channel:Channel|"ebay_unassigned";listingId:string;priceMinor:number|null;currency:string|null;proof:string;observedAt:string|null};
export type Snapshot={sourceReference:string;title:string;location:"IL"|"FR";storagePath:string;photoPath:string;identityProof:string;productId:string|null;legacyId:string;status:Status;physicalCheckedAt:string|null;physicalProof:string;rawAvailability:string;commercialStatus:string;restrictions:string;technique:string;dimensions:string;subject:string;artist:string;period:string;fieldSources:Record<string,string>;observations:Observation[]};
export type SourceRow={line:number;ref:string;sourceUpdatedAt:string;snapshot:Snapshot;issues:string[];notes:string[]};
export type StockRow={stock_ref:string;product_id:string|null;location:"IL"|"FR";status:Status;checked_at:string;first_verified_at:string|null;catalog_linked_at:string|null;evidence_ref:string;source_updated_at:string|null;source_snapshot:Snapshot|null};
export type MetadataIdentity={product_id:string;storage_reference:string|null;storage_country:string|null};
export type Baseline={catalog:CatalogRecord[];listings:Listing[];stocks:StockRow[];metadata:MetadataIdentity[]};
export type Action="new"|"update"|"unchanged"|"stale"|"review";
export type PlanRow=SourceRow&{action:Action;prior:StockRow|null};
export type Plan={rows:PlanRow[];counts:Record<Action,number>;exportedAt:string};
export type Cell={state:"published"|"inactive"|"sale_signal"|"linked_unknown"|"not_observed"|"not_published"|"conflict";prices:{amount:number;currency:string}[];ids:string[]};
export type MatrixRow={ref:string;title:string;location:string;status:Status;productId:string|null;cells:Record<Channel,Cell>;publicationReview:boolean;warnings:string[]};

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const norm=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const text=(s:string,max=1000)=>s.trim().slice(0,max);
const stable=(s:string)=>/^[A-Za-z0-9_-]{1,100}$/.test(s)?s.toUpperCase():/^Etsy \d{6,20}$/i.test(s)?"ETSY-"+s.split(" ")[1]:"";
const exactListing=(s:string)=>/^\d{6,20}(?:\.0+)?$/.test(s)?s.replace(/\.0+$/,""):"";
const account=(s:string)=>norm(s)==="oldmasterart"?"oldmasterart":norm(s)==="europeanheritageart"?"europeanheritageart":null;
const currency=(s:string)=>/^[A-Z]{3}$/.test(s.toUpperCase())?s.toUpperCase():null;
export function isoDate(s:string,now:Date):string|null{
  if(!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(s))return null;
  const y=Number(s.slice(0,4)),m=Number(s.slice(5,7)),d=Number(s.slice(8,10));const days=new Date(Date.UTC(y,m,0)).getUTCDate();
  if(m<1||m>12||d<1||d>days)return null;
  const t=Date.parse(s.length===10?s+"T00:00:00Z":s);
  return Number.isFinite(t)&&t<=now.getTime()?new Date(t).toISOString():null;
}
function locationFrom(s:string):"IL"|"FR"|null{
  const v=norm(s.split(/[\\/]/)[0]);
  return v==="israel"||v==="il"?"IL":v==="france"||v==="fr"?"FR":null;
}
function allBy<T>(items:T[],key:(x:T)=>string){const map=new Map<string,T[]>();for(const item of items){const k=key(item);if(k)map.set(k,[...(map.get(k)||[]),item]);}return map;}
const unique=<T,>(values:T[])=>[...new Set(values)];
function normalizedObservation(channel:Observation["channel"],id:string,price:string,devise:string,proof:string,date:string,now:Date):Observation{
  return{channel,listingId:id,priceMinor:moneyMinor(price),currency:currency(devise),proof:text(proof,1500),observedAt:isoDate(date,now)};
}
function keyFor(o:Observation):string{
  if(o.channel==="poykee")return JSON.stringify(["poykee","poykee",o.listingId]);
  if(o.channel==="ebay_unassigned")return JSON.stringify(["ebay","unassigned",o.listingId]);
  return listingKey({provider:o.channel==="etsy"?"etsy":"ebay",account:o.channel==="etsy"?ETSY_ACCOUNT:o.channel,listingId:o.listingId});
}
export function parseMacRegister(raw:string,exportTime:string,now:Date):{rows:SourceRow[];exportedAt:string}{
  if(new TextEncoder().encode(raw).length>MAX_IMPORT_BYTES)throw new Error("Fichier supérieur à 3,5 Mo : séparer en lots sans changer les références.");
  const exportedAt=isoDate(exportTime,now);if(!exportedAt)throw new Error("Date UTC de l’export requise, non future.");
  let table:string[][]|null=null;
  for(const delimiter of [",",";","\t"]){try{const a=parseCsv(raw,delimiter);if(a[0]?.some(c=>norm(c)==="reference")&&a[0]?.some(c=>norm(c)==="emplacement")){table=a;break;}}catch{/* try delimiter */}}
  if(!table||table.length<2)throw new Error("CSV du registre attendu (Référence, Emplacement, Identité / preuve, Photo Mac, Disponibilité physique).");
  const headers=table[0].map(norm);if(new Set(headers).size!==headers.length)throw new Error("Colonnes dupliquées.");
  for(const col of ["reference","emplacement","identitepreuve","photomac","disponibilitephysique"])if(!headers.includes(col))throw new Error("Colonne obligatoire manquante : "+col);
  if(table.length>10001)throw new Error("Max. 10 000 fiches par lot.");
  const rows:SourceRow[]=table.slice(1).map((cells,index)=>{
    const issues:string[]=[],notes:string[]=[];
    if(cells.length!==headers.length)issues.push("Nombre de colonnes incorrect.");
    const get=(...names:string[])=>{for(const n of names){const i=headers.indexOf(norm(n));if(i>=0&&cells[i]?.trim())return cells[i].trim();}return "";};
    const sourceReference=get("Référence"),ref=stable(sourceReference);
    const storagePath=get("Emplacement"),photoPath=get("Photo Mac"),location=locationFrom(storagePath)||locationFrom(photoPath);
    const photoLocation=locationFrom(photoPath);
    const title=get("Titre catalogue","Titre");
    const identityProof=get("Identité / preuve"),physicalProof=get("Preuve disponibilité physique");
    const requestedProduct=get("ID Supabase"),productId=uuid.test(requestedProduct)?requestedProduct.toLowerCase():null;
    if(!ref)issues.push("Référence permanente invalide.");
    if(!location||!storagePath||!photoPath||!photoLocation||photoLocation!==location||locationFrom(storagePath)!==location)issues.push("Emplacement et photo Mac non cohérents.");
    if(!identityProof||/nonverifi|nonconfirm|incert|acorrobor|ambigu/.test(norm(identityProof)))issues.push("Preuve d’identité absente ou incertaine.");
    if(requestedProduct&&!productId)issues.push("ID Supabase non valide.");
    if(sourceReference!==ref&&/^Etsy /i.test(sourceReference))notes.push("Référence historique Etsy conservée; clé technique normalisée.");
    const rawAvailability=get("Disponibilité physique"),availability=norm(rawAvailability);
    const physicalCheckedAt=isoDate(get("Date de vérification physique"),now);
    const rawStatus=({disponible:"available",available:"available",reserve:"reserved",reserved:"reserved",vendu:"sold",sold:"sold"} as Record<string,Status>)[availability];
    let status:Status="unverified";
    if(rawStatus&&physicalCheckedAt&&physicalProof&&!/nonverifi|nonconfirm|incert|acorrobor|ambigu/.test(norm(physicalProof)))status=rawStatus;
    else if(rawStatus){notes.push("Statut physique non étayé par date et preuve; non vérifié.");if(rawStatus!=="available")issues.push("Signal de vente ou réservation à contrôler.");}
    if(status==="unverified")notes.push("Fiche documentaire, non disponible à la vente.");
    const commercialStatus=get("Statut commercial"),restrictions=[get("Contradictions ou restrictions"),get("Blocages commerciaux")].filter(Boolean).join(" | ");
    if(restrictions)notes.push("Restrictions documentaires/commerciales présentes.");
    const timeText=get("Date de mise à jour","source_updated_at");
    const sourceUpdatedAt=timeText?isoDate(timeText,now):exportedAt;
    if(!sourceUpdatedAt||sourceUpdatedAt>exportedAt)issues.push("Date de mise à jour invalide ou postérieure à l’export.");
    if(physicalCheckedAt&&sourceUpdatedAt&&physicalCheckedAt>sourceUpdatedAt)issues.push("Vérification physique postérieure à la fiche.");
    const observations:Observation[]=[];
    if(productId)observations.push(normalizedObservation("poykee",productId,get("Prix Poykee"),get("Devise Poykee"),identityProof,"",now));
    const ebayRaw=get("ID eBay");
    if(ebayRaw){
      const id=exactListing(ebayRaw),proof=get("Classe de preuve eBay"),channel=account(get("Compte eBay","eBay account"))||"ebay_unassigned";
      if(!id||!proof)issues.push("ID ou preuve eBay invalide.");
      else {observations.push(normalizedObservation(channel,id,get("Prix eBay"),get("Devise eBay"),proof,get("Date de l’export eBay"),now));if(channel==="ebay_unassigned")notes.push("Compte eBay à confirmer (jamais déduit du pays).");}
    }
    // An additional account may be present independently of the legacy column.
    for(const [channel,label] of [["oldmasterart","OldMasterArt"],["europeanheritageart","EuropeanHeritageArt"]] as const){
      const rawId=get("ID eBay "+label);if(!rawId)continue;const id=exactListing(rawId),proof=get("Preuve eBay "+label);
      if(!id||!proof)issues.push("ID ou preuve "+label+" invalide.");
      else observations.push(normalizedObservation(channel,id,get("Prix eBay "+label),get("Devise eBay "+label),proof,get("Date export eBay "+label),now));
    }
    const etsyRaw=get("ID Etsy vérifié"),etsyProof=get("Statut preuve Etsy");
    if(etsyRaw){const id=exactListing(etsyRaw);if(!id||!etsyProof)issues.push("ID ou preuve Etsy invalide.");else observations.push(normalizedObservation("etsy",id,get("Prix Etsy (unité de vente)"),get("Devise Etsy"),etsyProof,get("Date export Etsy"),now));}
    if(observations.some(o=>o.priceMinor!==null&&!o.currency))notes.push("Prix sans devise : non comparable.");
    if(sourceReference.length>100||storagePath.length>1000||photoPath.length>1000||identityProof.length>2500||physicalProof.length>1000)issues.push("Preuve ou chemin trop long; conserver la source sans la tronquer.");
    const snapshot:Snapshot={sourceReference,title:text(title),location:location||"IL",storagePath:text(storagePath),photoPath:text(photoPath),identityProof:text(identityProof,2500),productId,legacyId:text(get("ID fiche CSV"),200),status,physicalCheckedAt,physicalProof:text(physicalProof),rawAvailability:text(rawAvailability,200),commercialStatus:text(commercialStatus,300),restrictions:text(restrictions,2000),technique:text(get("Technique"),300),dimensions:text(get("Dimensions"),300),subject:text(get("Sujet"),300),artist:text(get("Artiste"),300),period:text(get("Époque"),300),fieldSources:Object.fromEntries(["Technique","Dimensions","Artiste","Époque","Sujet"].map(k=>[k,text(get("Source "+k),500)])),observations};
    if(new Set(observations.map(keyFor)).size!==observations.length)issues.push("Annonce répétée dans la fiche.");
    return{line:index+2,ref,sourceUpdatedAt:sourceUpdatedAt||exportedAt,snapshot,issues,notes};
  });
  return{rows,exportedAt};
}

export function planImport(source:ReturnType<typeof parseMacRegister>,baseline:Baseline):Plan{
  const byRef=allBy(source.rows,r=>r.ref),byProduct=allBy(source.rows,r=>r.snapshot.productId||""),byPhoto=allBy(source.rows,r=>r.snapshot.photoPath.toLowerCase());
  const byListing=allBy(source.rows.flatMap(r=>r.snapshot.observations.filter(o=>o.channel!=="poykee").map(o=>({ref:r.ref,key:keyFor(o),id:o.listingId,provider:o.channel==="etsy"?"etsy":"ebay"}))),v=>v.key);
  // A legacy unassigned eBay ID may collide with either account; flag all such parties.
  const byExternalId=allBy(source.rows.flatMap(r=>r.snapshot.observations.filter(o=>o.channel!=="poykee").map(o=>({ref:r.ref,key:(o.channel==="etsy"?"etsy":"ebay")+":"+o.listingId}))),v=>v.key);
  const products=allBy(baseline.catalog,p=>p.id),stocks=allBy(baseline.stocks,s=>s.stock_ref),stockProducts=allBy(baseline.stocks,s=>s.product_id||"");
  const existingPhotos=allBy(baseline.stocks,s=>s.source_snapshot?.photoPath?.toLowerCase()||"");
  const existingObservations=allBy(baseline.stocks.flatMap(s=>(s.source_snapshot?.observations||[]).filter(o=>o.channel!=="poykee").map(o=>({ref:s.stock_ref,key:(o.channel==="etsy"?"etsy":"ebay")+":"+o.listingId}))),v=>v.key);
  // The live database's historic storage_reference was copied from SKU.
  // Preserve it; it is not the permanent physical reference unless independently
  // distinguished by a country or explicit permanent reference convention.
  const physicalMetadata=baseline.metadata.filter(m=>{
    const reference=m.storage_reference?.trim()||"";
    if(!reference)return Boolean(m.storage_country?.trim());
    return Boolean(m.storage_country?.trim())||/^(?:IL-|FR-|ETSY-)/i.test(reference)||!products.get(m.product_id)?.some(p=>p.sku===reference);
  });
  const metaRefs=allBy(physicalMetadata,m=>m.storage_reference?stable(m.storage_reference):"");
  const metaProducts=allBy(physicalMetadata,m=>m.product_id);
  const existingListings=allBy(baseline.listings,l=>listingKey(l));
  const counts:Record<Action,number>={new:0,update:0,unchanged:0,stale:0,review:0};
  const rows=source.rows.map(r=>{
    const issues=[...r.issues],notes=[...r.notes],s=r.snapshot,id=s.productId,prior=stocks.get(r.ref)?.[0]||null;
    if((byRef.get(r.ref)?.length||0)>1||(stocks.get(r.ref)?.length||0)>1)issues.push("Référence dupliquée.");
    if(id&&((byProduct.get(id)?.length||0)>1||(products.get(id)?.length||0)!==1||stockProducts.get(id)?.some(x=>x.stock_ref!==r.ref)))issues.push("ID Supabase absent, dupliqué ou lié à une autre référence.");
    if((byPhoto.get(s.photoPath.toLowerCase())?.length||0)>1||existingPhotos.get(s.photoPath.toLowerCase())?.some(x=>x.stock_ref!==r.ref))issues.push("Même fichier Mac pour plusieurs références.");
    if(prior?.product_id&&prior.product_id!==id)issues.push("Le lien catalogue déjà validé ne peut pas être retiré ou remplacé par import.");
    if(metaRefs.get(r.ref)?.some(m=>m.product_id!==id))issues.push("Référence déjà présente dans product_metadata pour un autre produit.");
    if(id&&metaProducts.get(id)?.some(m=>m.storage_reference&&stable(m.storage_reference)!==r.ref))issues.push("Référence physique existante contradictoire dans product_metadata.");
    if(id&&metaProducts.get(id)?.some(m=>m.storage_country&&locationFrom(m.storage_country)!==s.location))issues.push("Pays contradictoire dans product_metadata.");
    if(s.status==="available"&&s.restrictions)issues.push("Disponibilité physique et restrictions commerciales : validation requise.");
    if(prior&&prior.location!==s.location)issues.push("Déplacement entre pays à valider manuellement.");
    if(prior&&(prior.status==="sold"||prior.status==="reserved")&&s.status!==prior.status)issues.push("Vente/réservation antérieure : réactivation interdite par import.");
    if(prior?.status==="available"&&s.status==="unverified")issues.push("Ne pas remplacer une vérification physique par un dossier non vérifié.");
    if(prior?.source_snapshot?.physicalCheckedAt&&s.physicalCheckedAt&&s.physicalCheckedAt<prior.source_snapshot.physicalCheckedAt)issues.push("Preuve physique antérieure à celle déjà enregistrée.");
    const linkedIds=new Set<string>();
    if(s.status==="available"&&id&&baseline.listings.some(l=>l.linkedProductId===id&&(l.status==="sale_signal"||l.quantity===0)))issues.push("Signal de vente sur une annonce liée : disponibilité à contrôler.");
    for(const o of s.observations.filter(o=>o.channel!=="poykee")){
      const key=keyFor(o),external=(o.channel==="etsy"?"etsy":"ebay")+":"+o.listingId;
      if((byListing.get(key)?.length||0)>1||unique((byExternalId.get(external)||[]).map(x=>x.ref)).length>1||existingObservations.get(external)?.some(x=>x.ref!==r.ref))issues.push("Annonce rattachée à plusieurs références : "+o.listingId);
      const matches=o.channel==="ebay_unassigned"?baseline.listings.filter(l=>l.provider==="ebay"&&l.listingId===o.listingId):(existingListings.get(key)||[]);
      if(matches.length>1)issues.push("Plusieurs annonces existantes pour le même ID : "+o.listingId);
      for(const l of matches){if(l.linkedProductId)linkedIds.add(l.linkedProductId);if(l.status==="sale_signal"||l.quantity===0){notes.push("Signal vente/quantité nulle "+o.listingId+" : publication bloquée.");if(s.status==="available")issues.push("Signal de vente contradictoire avec le stock disponible.");}}
    }
    if(linkedIds.size>1||(linkedIds.size>0&&(!id||!linkedIds.has(id))))issues.push("Lien existant marketplace_listings contradictoire ou à confirmer.");
    const equal=prior?.source_snapshot&&JSON.stringify(prior.source_snapshot)===JSON.stringify(s);
    // Postgres returns jsonb keys in a different order. Compare canonical values.
    const same=prior?.source_snapshot&&canonical(prior.source_snapshot)===canonical(s);
    let action:Action="new";
    if(issues.length)action="review";
    else if(prior){
      if(!prior.source_updated_at||!prior.source_snapshot){action="review";issues.push("Fiche antérieure sans version Mac : contrôle manuel.");}
      else if(same||equal)action="unchanged";
      else if(Date.parse(r.sourceUpdatedAt)<Date.parse(prior.source_updated_at))action="stale";
      else if(Date.parse(r.sourceUpdatedAt)===Date.parse(prior.source_updated_at)){action="review";issues.push("Même version mais contenu différent.");}
      else action="update";
    }
    counts[action]++;
    return{...r,issues:unique(issues),notes:unique(notes),prior,action};
  });
  return{rows,counts,exportedAt:source.exportedAt};
}
export function canonical(value:unknown):string{
  if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
  if(value&&typeof value==="object"){const record=value as Record<string,unknown>;return "{"+Object.keys(record).sort().map(k=>JSON.stringify(k)+":"+canonical(record[k])).join(",")+"}";}
  return JSON.stringify(value)??"null";
}
const cell=():Cell=>({state:"not_observed",prices:[],ids:[]});
function addPrice(c:Cell,amount:number|null,currency:string|null){if(amount!==null&&currency&&!c.prices.some(p=>p.amount===amount&&p.currency===currency))c.prices.push({amount,currency});}
export function buildMatrix(baseline:Baseline,plan?:Plan,now=new Date()):MatrixRow[]{
  const products=new Map(baseline.catalog.map(p=>[p.id,p])),listingsFor=allBy(baseline.listings,l=>l.linkedProductId||""),listingsByKey=allBy(baseline.listings,listingKey);
  const pending=new Map((plan?.rows||[]).filter(r=>r.ref&&(r.action==="new"||r.action==="update")).map(r=>[r.ref,r]));
  const combined=[...baseline.stocks.map(s=>({ref:s.stock_ref,s:s.source_snapshot,id:s.product_id,status:s.status,location:s.location,checked:s.checked_at,notes:[] as string[]}))];
  for(const r of pending.values()){const i=combined.findIndex(x=>x.ref===r.ref);const entry={ref:r.ref,s:r.snapshot,id:r.snapshot.productId,status:r.snapshot.status,location:r.snapshot.location,checked:r.snapshot.physicalCheckedAt||"",notes:r.notes};if(i<0)combined.push(entry);else combined[i]=entry;}
  const linked=new Set(combined.flatMap(r=>r.id?[r.id]:[]));
  const base=combined.map(r=>({ref:r.ref,s:r.s,id:r.id,status:r.status,location:r.location as string,checked:r.checked,notes:r.notes}));
  for(const p of baseline.catalog)if(!linked.has(p.id))base.push({ref:"",s:null,id:p.id,status:"unverified",location:"",checked:"",notes:[]});
  return base.map(r=>{
    const p=r.id?products.get(r.id):undefined;const cells={poykee:cell(),oldmasterart:cell(),europeanheritageart:cell(),etsy:cell()};const warnings=[...r.notes];
    if(p){cells.poykee.state=p.published?"published":"not_published";cells.poykee.ids=[p.id];addPrice(cells.poykee,p.price,"USD");}
    else if(r.ref)cells.poykee.state="not_published";
    const found=[...(r.id?listingsFor.get(r.id)||[]:[])];
    for(const o of r.s?.observations||[]){if(o.channel==="ebay_unassigned"){warnings.push("Compte eBay non attribué : "+o.listingId);continue;}const c=cells[o.channel];if(!c.ids.includes(o.listingId))c.ids.push(o.listingId);addPrice(c,o.priceMinor,o.currency);if(o.channel!=="poykee"&&c.state==="not_observed")c.state="linked_unknown";found.push(...(listingsByKey.get(keyFor(o))||[]));}
    for(const l of found){
      const channel:Channel|null=l.provider==="etsy"&&l.account===ETSY_ACCOUNT?"etsy":l.provider==="ebay"?account(l.account):null;if(!channel)continue;
      const c=cells[channel];if(!c.ids.includes(l.listingId))c.ids.push(l.listingId);addPrice(c,l.priceMinor,l.currency);
      const state=l.linkedProductId&&l.linkedProductId!==r.id?"conflict":l.status==="sale_signal"||l.quantity===0?"sale_signal":l.status==="active"?"published":l.status==="inactive"?"inactive":"linked_unknown";
      if(c.state==="conflict"||state==="conflict")c.state="conflict";else if(c.state==="sale_signal"||state==="sale_signal")c.state="sale_signal";else if(c.state==="published"||state==="published")c.state="published";else c.state=state;
    }
    const fresh=Boolean(r.checked&&Number.isFinite(Date.parse(r.checked))&&Date.parse(r.checked)<=now.getTime()&&now.getTime()-Date.parse(r.checked)<=7*86400000);
    const publicationReview=Boolean(r.ref&&r.status==="available"&&fresh&&p&&p.inventory!==null&&p.inventory>0&&p.imageUrls.length&&p.price!==null&&!r.s?.restrictions&&r.s?.identityProof&&!warnings.some(w=>/signal|non attribue/i.test(w.normalize("NFD").replace(/[\u0300-\u036f]/g,"")))&&Object.values(cells).every(c=>c.state!=="conflict"&&c.state!=="sale_signal")&&Object.values(cells).some(c=>c.state==="not_published"||c.state==="inactive"||c.state==="not_observed"));
    return{ref:r.ref,title:p?.title||r.s?.title||"Fiche physique sans catalogue",location:r.location,status:r.status,productId:r.id,cells,publicationReview,warnings:unique(warnings)};
  });
}
