/** Read-only multichannel review. No publishing, payment or database writes. */
export const MAX_REPORT_BYTES=12_000_000;
const MAX_ROWS=25000;
const MAX_CELL=100000;
export type Provider="ebay"|"etsy";
export type ReportKind="active"|"orders";
export type CatalogRecord={id:string;slug:string;title:string;sku:string;description:string;price:number|null;imageUrls:string[];published:boolean;inventory:number|null;category:string};
export type Listing={provider:Provider;account:string;listingId:string;marketplace:string;title:string;sku:string;imageUrls:string[];priceMinor:number|null;currency:string|null;quantity:number|null;status:"active"|"inactive"|"unknown"|"sale_signal";observedAt:string|null;origin:"database"|"report";linkedProductId:string|null;orderIds:string[]};
export type Report={provider:Provider;account:string;kind:ReportKind;observedAt:string;listings:Listing[];rowCount:number;notes:string[]};
export type Candidate={productId:string;reasons:string[];score:number};
export type Match={key:string;listing:Listing;candidates:Candidate[];decision:"mapped_review"|"strong_review"|"ambiguous"|"review"|"unmatched";saleSignal:boolean;notes:string[]};
export type ReviewLink={listingKey:string;productId:string;evidence:string;reviewedAt:string};
export type PublicationDraft={id:string;productId:string;productTitle:string;provider:"poykee"|Provider;account:string;action:"create"|"revise"|"end";listingId:string|null;title:string;description:string;imageUrls:string[];priceMinor:number|null;currency:string|null;reviewedAt:string;state:"draft_only";warnings:string[]};
const idPattern=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;
const clean=(v:unknown,max=500)=>typeof v==="string"?v.trim().slice(0,max):"";
const normalized=(v:string)=>v.normalize("NFKC").toLocaleLowerCase("en-US").replace(/\s+/g," ").trim();
const safeId=(v:unknown)=>typeof v==="string"&&idPattern.test(v.trim())?v.trim():"";
const providerOk=(v:string):v is Provider=>v==="ebay"||v==="etsy";
export const listingKey=(row:Pick<Listing,"provider"|"account"|"listingId">)=>JSON.stringify([row.provider,row.account,row.listingId]);
const whole=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:null;
const curr=(v:unknown)=>typeof v==="string"&&/^[A-Z]{3}$/.test(v.trim().toUpperCase())?v.trim().toUpperCase():null;
export function moneyMinor(input:unknown):number|null{
  if(typeof input!=="string"&&typeof input!=="number")return null;
  let s=String(input).trim().replace(/^([A-Z]{3}|[$€£])\s*/,"").replace(/\s*([A-Z]{3}|[$€£])$/," ").trim();
  // Explicitly support decimal dot or decimal comma, not ambiguous grouped values.
  if(!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(s))return null;
  s=s.replace(",",".");const [a,b=""]=s.split(".");const n=Number(a)*100+Number(b.padEnd(2,"0"));
  return Number.isSafeInteger(n)&&n>0?n:null;
}
function date(input:unknown,now:Date):string|null{
  if(typeof input!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(input))return null;
  const y=Number(input.slice(0,4)),m=Number(input.slice(5,7)),d=Number(input.slice(8,10));const leap=y%4===0&&(y%100!==0||y%400===0);
  if(m<1||m>12||d<1||d>[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1]||Number(input.slice(11,13))>23||Number(input.slice(14,16))>59||Number(input.slice(17,19))>59)return null;
  const t=Date.parse(input);return Number.isFinite(t)&&t<=now.getTime()?new Date(t).toISOString():null;
}
export function photoIdentity(raw:string):string|null{
  try{
    const wix=raw.match(/^wix:image:\/\/v1\/([^/#]+)/);const url=new URL(wix?"https://static.wixstatic.com/media/"+wix[1]:raw);
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
    if(url.hostname==="i.ebayimg.com"){
      const m=url.pathname.match(/^\/images\/g\/([A-Za-z0-9_~-]+)\/(?:s-l\d+|\$_\d+)\.(?:jpg|jpeg|png|webp)$/i);
      if(m)return "ebay-image:"+m[1];
    }
    // No arbitrary query stripping or guessed equivalence across different hosts.
    return url.href;
  }catch{return null;}
}
const urls=(value:unknown)=>Array.isArray(value)?[...new Set(value.filter((x):x is string=>typeof x==="string"&&x.length<=2000&&photoIdentity(x)!==null))].slice(0,20):[];
export function normalizeCatalog(raw:Record<string,unknown>,metadata?:Record<string,unknown>):CatalogRecord|null{
  const id=safeId(raw.id);const title=clean(raw.title,1000);if(!id||!title)return null;
  return{id,slug:clean(raw.slug,500),title,sku:clean(raw.sku,200),description:clean(raw.description,50000),price:moneyMinor(raw.price),imageUrls:urls([raw.image_url,...(Array.isArray(metadata?.image_urls)?metadata.image_urls:[])]),published:raw.published===true,inventory:whole(raw.inventory),category:clean(raw.category,500)};
}
export function normalizeStoredListing(raw:Record<string,unknown>,now:Date):Listing|null{
  const provider=clean(raw.provider),account=safeId(raw.account_id),listingId=safeId(raw.listing_id);if(!providerOk(provider)||!account||!listingId)return null;
  const status=normalized(clean(raw.status));return {provider,account,listingId,marketplace:clean(raw.marketplace,100),title:clean(raw.title,1000),sku:clean(raw.sku,200),imageUrls:urls(raw.image_urls),priceMinor:moneyMinor(raw.price),currency:curr(raw.currency),quantity:whole(raw.quantity),status:status==="sold"||status==="reserved"?"sale_signal":status==="active"?"active":["inactive","expired","ended","draft","deactivated"].includes(status)?"inactive":"unknown",observedAt:date(raw.last_synced_at,now),origin:"database",linkedProductId:safeId(raw.product_id)||null,orderIds:[]};
}

/** RFC-style quoted CSV, including multiline cells. All IDs remain text. */
export function parseCsv(text:string,delimiter=","):string[][]{
  if(new TextEncoder().encode(text).length>MAX_REPORT_BYTES)throw new Error("Report exceeds the 12 MB limit.");
  if(![",",";","\t"].includes(delimiter))throw new Error("Unsupported delimiter.");
  text=text.replace(/^\uFEFF/,"");let rows:string[][]=[],row:string[]=[],cell="",quoted=false,afterQuote=false;
  const field=()=>{if(cell.length>MAX_CELL)throw new Error("A report cell is too large.");row.push(cell);cell="";afterQuote=false;if(row.length>250)throw new Error("Too many report columns.");};
  const line=()=>{field();if(row.some(value=>value.trim()))rows.push(row);row=[];if(rows.length>MAX_ROWS+10)throw new Error("Report contains too many rows.");};
  for(let i=0;i<text.length;i++){
    const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;afterQuote=true;}}else cell+=c;}
    else if(afterQuote){if(c===delimiter)field();else if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;line();}else if(c!==" "&&c!=="\t")throw new Error("Malformed quoted CSV field.");}
    else if(c==='"'){if(cell!=="")throw new Error("Malformed CSV quote.");quoted=true;}
    else if(c===delimiter)field();else if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;line();}else cell+=c;
    if(cell.length>MAX_CELL)throw new Error("A report cell is too large.");
  }
  if(quoted)throw new Error("CSV has an unterminated quote.");if(cell||row.length||afterQuote)line();return rows;
}
const header=(v:string)=>normalized(v).replace(/^\*+/,"").replace(/[^a-z0-9]+/g,"");
const ALIASES={id:["listingid","itemnumber","itemid","itemlistingid","ebayitemnumber","listingnumber","numrodelobjet","numerodelobjet"],title:["title","itemtitle","listingtitle","titre","titredelobjet"],sku:["sku","customlabelsku","customlabel","customlabelskuvalue","sellerinventorynumber","reference"],price:["price","currentprice","startprice","itemprice","saleprice","prix"],currency:["currency","currencycode","devise"],quantity:["availablequantity","quantityavailable","quantity","qty","quantite"],marketplace:["marketplace","site","ebaysite","marketplaceid"],images:["imageurls","imageurl","pictureurl","picurl","photo1","image1"],orderId:["ordernumber","orderid","receiptid","transactionid","numrodecommande","numerodecommande"]};
function indexes(row:string[]){const h=row.map(header);return Object.fromEntries(Object.entries(ALIASES).map(([key,aliases])=>[key,h.findIndex(x=>aliases.includes(x))])) as Record<keyof typeof ALIASES,number>;}
function findReport(text:string,kind:ReportKind){
  for(const delimiter of [",",";","\t"]){
    let rows:string[][];try{rows=parseCsv(text,delimiter);}catch{continue;}
    for(let n=0;n<Math.min(rows.length,10);n++){
      const ix=indexes(rows[n]);if(ix.id>=0&&(kind==="orders"?ix.orderId>=0:ix.title>=0)){
        if(new Set(rows[n].map(header).filter(Boolean)).size!==rows[n].map(header).filter(Boolean).length)throw new Error("Duplicate report headers; export a clean report.");
        return{rows:rows.slice(n+1),columns:rows[n].length,ix};
      }
    }
  }
  throw new Error(kind==="orders"?"Required listing ID and order ID columns are missing. Use a report containing both IDs.":"Required listing ID and title columns are missing. Use a Seller Hub active-listings report or normalized export.");
}
export function importReport(text:string,options:{provider:Provider;account:string;kind:ReportKind;observedAt:string},now:Date):Report{
  if(!providerOk(options.provider)||!safeId(options.account)||!["active","orders"].includes(options.kind))throw new Error("Select the exact marketplace account and report type.");
  const observedAt=date(options.observedAt,now);if(!observedAt)throw new Error("Enter the actual report export time, not a future time.");
  const {rows,columns,ix}=findReport(text,options.kind);if(!rows.length)throw new Error("No listing rows were found; an empty report never proves sales or withdrawals.");
  const byId=new Map<string,Listing>();let duplicates=0;
  for(let i=0;i<rows.length;i++){
    const r=rows[i];if(r.length!==columns)throw new Error("Unexpected column count in report row "+(i+1)+".");
    const val=(key:keyof typeof ALIASES)=>ix[key]>=0?r[ix[key]].trim():"";
    const listingId=safeId(val("id"));if(!listingId)throw new Error("Invalid or missing listing ID at report row "+(i+1)+". IDs must be exact text, not spreadsheet scientific notation.");
    if(/^\d+[eE][+-]?\d+$/.test(listingId))throw new Error("Scientific notation listing ID; export again as text.");
    const orderId=options.kind==="orders"?safeId(val("orderId")):"";if(options.kind==="orders"&&!orderId)throw new Error("Missing exact order ID at report row "+(i+1)+".");
    const quantity=val("quantity");const parsedQty=/^\d{1,9}$/.test(quantity)?Number(quantity):null;
    const item:Listing={provider:options.provider,account:options.account,listingId,marketplace:clean(val("marketplace"),100),title:clean(val("title"),1000),sku:clean(val("sku"),200),imageUrls:urls(val("images").split(/\s*[|;]\s*/).filter(Boolean)),priceMinor:moneyMinor(val("price")),currency:curr(val("currency")),quantity:parsedQty,status:options.kind==="orders"?"sale_signal":"active",observedAt,origin:"report",linkedProductId:null,orderIds:orderId?[orderId]:[]};
    const old=byId.get(listingId);if(old){duplicates++;if(options.kind==="active")throw new Error("Duplicate listing ID in active report: "+listingId+". Resolve account/variation identity before importing.");old.orderIds=[...new Set([...old.orderIds,orderId])];continue;}
    byId.set(listingId,item);
  }
  return {provider:options.provider,account:options.account,kind:options.kind,observedAt,listings:[...byId.values()],rowCount:rows.length,notes:["Report is evidence only. No stock or listing is changed.",...(options.kind==="orders"?["Order rows are blocking sale signals, not proof of paid or fulfilled orders."]:[]),...(duplicates?[duplicates+" additional order row(s) grouped by listing ID."]:[])]};
}

function appendIndex(map:Map<string,Set<string>>,key:string,id:string){if(!key)return;let set=map.get(key);if(!set){set=new Set();map.set(key,set);}set.add(id);}
export function matchListings(catalog:CatalogRecord[],observations:Listing[]):Match[]{
  const products=new Map<string,CatalogRecord>(),sku=new Map<string,Set<string>>(),title=new Map<string,Set<string>>(),photo=new Map<string,Set<string>>();
  for(const p of catalog){if(products.has(p.id))throw new Error("Duplicate catalog ID. Reconciliation cannot continue.");products.set(p.id,p);appendIndex(sku,normalized(p.sku),p.id);appendIndex(title,normalized(p.title),p.id);for(const image of p.imageUrls){const key=photoIdentity(image);if(key)appendIndex(photo,key,p.id);}}
  const groups=new Map<string,Listing[]>();for(const listing of observations){const k=listingKey(listing);const g=groups.get(k)??[];g.push(listing);groups.set(k,g);}
  const matches:Match[]=[];
  for(const [key,group] of groups){
    const sorted=[...group].sort((a,b)=>(b.observedAt??"").localeCompare(a.observedAt??""));const latest=sorted[0];
    const saleSignal=group.some(l=>l.status==="sale_signal"||l.quantity===0);const linked=[...new Set(group.map(l=>l.linkedProductId).filter((id):id is string=>!!id))];
    // Merge evidence, never discard a prior sale because a newer active report exists.
    const listing:Listing={...latest,title:sorted.find(l=>l.title)?.title??"",sku:sorted.find(l=>l.sku)?.sku??"",imageUrls:[...new Set(sorted.flatMap(l=>l.imageUrls))].slice(0,20),linkedProductId:linked.length===1?linked[0]:null,orderIds:[...new Set(group.flatMap(l=>l.orderIds))],status:saleSignal?"sale_signal":latest.status};
    const reasons=new Map<string,Set<string>>();const add=(id:string,reason:string)=>{const set=reasons.get(id)??new Set<string>();set.add(reason);reasons.set(id,set);};
    for(const id of linked)if(products.has(id))add(id,"Existing catalog mapping (not a physical verification)");
    for(const id of sku.get(normalized(listing.sku))??[])add(id,"Exact SKU / storage reference");
    for(const id of title.get(normalized(listing.title))??[])add(id,"Exact normalized title");
    for(const image of listing.imageUrls){const p=photoIdentity(image);if(p)for(const id of photo.get(p)??[])add(id,"Same image URL / eBay image identity (not pixel comparison)");}
    const candidates=[...reasons].map(([productId,reasons])=>{const r=[...reasons];return{productId,reasons:r,score:r.reduce((n,v)=>n+(v.startsWith("Existing")?100:v.startsWith("Same")?40:v.startsWith("Exact SKU")?10:5),0)};}).sort((a,b)=>b.score-a.score||a.productId.localeCompare(b.productId));
    const best=candidates[0];const hasPhoto=(c:Candidate)=>c.reasons.some(r=>r.startsWith("Same image"));const photoCandidates=candidates.filter(hasPhoto);
    let decision:Match["decision"]="unmatched";const notes:string[]=[];
    if(linked.length>1||linked.some(id=>!products.has(id))){decision="ambiguous";notes.push("Stored mapping conflict or missing catalog row.");}
    else if(linked.length===1){decision="mapped_review";if(photoCandidates.some(c=>c.productId!==linked[0])){decision="ambiguous";notes.push("Image evidence conflicts with the stored mapping.");}}
    else if(best&&photoCandidates.length===1&&hasPhoto(best)&&best.reasons.some(r=>r.startsWith("Exact"))){decision="strong_review";}
    else if(candidates.length>1){decision="ambiguous";}
    else if(best){decision="review";}
    if(saleSignal)notes.push("Possible sale, reservation or zero quantity: block automatic publication and review all channels.");
    if(!listing.observedAt)notes.push("Observation time unknown. Availability cannot be established.");
    notes.push("No candidate is automatically linked or marked available.");
    matches.push({key,listing,candidates:candidates.slice(0,30),decision,saleSignal,notes});
  }
  return matches.sort((a,b)=>Number(b.saleSignal)-Number(a.saleSignal)||a.key.localeCompare(b.key));
}

export function reviewLink(match:Match,catalog:CatalogRecord[],productId:string,evidence:string,now:Date):ReviewLink{
  if(!catalog.some(p=>p.id===productId)||!evidence.trim()||evidence.trim().length>300||!Number.isFinite(now.getTime()))throw new Error("Select an exact catalog item and document the manual evidence (1–300 characters). ");
  return{listingKey:match.key,productId,evidence:evidence.trim(),reviewedAt:now.toISOString()};
}
export function makePublicationDraft(input:{product:CatalogRecord;provider:"poykee"|Provider;account:string;action:"create"|"revise"|"end";listingId:string;title:string;description:string;price:string;currency:string;matches:Match[];reviews:ReviewLink[]},now:Date):PublicationDraft{
  const {product,provider,action}=input;if(!["poykee","ebay","etsy"].includes(provider)||!safeId(input.account)||!["create","revise","end"].includes(action)||!Number.isFinite(now.getTime()))throw new Error("Invalid publication draft.");
  const target=input.matches.filter(m=>m.listing.provider===provider&&m.listing.account===input.account&&(m.listing.linkedProductId===product.id||input.reviews.some(r=>r.listingKey===m.key&&r.productId===product.id)));
  const suspected=input.matches.filter(m=>m.listing.provider===provider&&m.listing.account===input.account&&m.candidates.some(c=>c.productId===product.id));
  const related=input.matches.filter(m=>m.listing.linkedProductId===product.id||input.reviews.some(r=>r.listingKey===m.key&&r.productId===product.id)||m.candidates.some(c=>c.productId===product.id));
  const warnings=["Draft only — never upload as a marketplace template until the exact account template/category has been verified.","Physical stock, all marketplace availability and price approval are required before publication."];
  if(related.some(m=>m.saleSignal))warnings.push("Sale/zero quantity signal on a linked or candidate channel — investigate before any new listing.");
  if(product.inventory===0||!product.published)warnings.push("Catalog item is not currently published with positive inventory; do not infer availability.");
  if(provider==="poykee"&&action==="create")throw new Error("This catalog item already has a Poykee product ID. Prepare a revision instead.");
  if(provider!=="poykee"&&action==="create"&&(target.length||suspected.length))throw new Error("This account already has a possible corresponding listing. Review it before preparing a new listing.");
  if(provider!=="poykee"&&action!=="create"&&!target.some(m=>m.listing.listingId===input.listingId))throw new Error("Revision/end requires the exact existing listing ID and an explicit catalog mapping or manual review.");
  const listingId=provider==="poykee"?product.id:action==="create"?null:safeId(input.listingId);if(action!=="create"&&!listingId)throw new Error("Listing ID missing.");
  const title=clean(input.title,1000),description=clean(input.description,50000),currency=curr(input.currency);const priceMinor=action==="end"?null:moneyMinor(input.price);
  if(action!=="end"&&(!title||!description||!currency||!["USD","EUR","GBP","CAD","AUD","ILS"].includes(currency)||priceMinor===null))throw new Error("Enter the channel title, description, positive price and supported currency. No price conversion is assumed.");
  if(provider==="ebay"&&title.length>80)warnings.push("eBay title exceeds 80 characters; edit the title before building the official template.");
  if(provider==="etsy"&&title.length>140)warnings.push("Etsy title exceeds 140 characters; review its channel-specific title.");
  if(!product.imageUrls.length&&action!=="end")warnings.push("No usable image URL in the central catalog; attach verified artwork photographs.");
  return{id:[product.id,provider,input.account,action,listingId??"new"].join("|"),productId:product.id,productTitle:product.title,provider,account:input.account,action,listingId,title,description,imageUrls:product.imageUrls,priceMinor,currency:action==="end"?null:currency,reviewedAt:now.toISOString(),state:"draft_only",warnings};
}

export const SESSION_SCHEMA="poykee.multichannel.session.v1";
function record(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==="object"&&!Array.isArray(v);}
/** Restore only sanitized report evidence and draft inputs; rerun all matching and validations on today's catalog. */
export function restoreSession(value:unknown,catalog:CatalogRecord[],stored:Listing[],now:Date):{reports:Report[];reviews:ReviewLink[];drafts:PublicationDraft[];warnings:string[]}{
  if(!record(value)||value.schema!==SESSION_SCHEMA||!Array.isArray(value.reports)||!Array.isArray(value.reviews)||!Array.isArray(value.drafts)||value.reports.length>100||value.reviews.length>MAX_ROWS||value.drafts.length>MAX_ROWS)throw new Error("Invalid multichannel session archive.");
  const reports:Report[]=[];let total=0;
  for(const unknownReport of value.reports){
    if(!record(unknownReport))throw new Error("Invalid archived report.");
    const r=unknownReport,provider=clean(r.provider),account=safeId(r.account),kind=r.kind,observedAt=date(r.observedAt,now);
    if(!providerOk(provider)||!account||(kind!=="active"&&kind!=="orders")||!observedAt||!Array.isArray(r.listings)||!r.listings.length)throw new Error("Invalid archived report identity.");
    total+=r.listings.length;if(total>MAX_ROWS)throw new Error("Session exceeds the total report row limit.");
    const seen=new Set<string>(),listings:Listing[]=[];
    for(const entry of r.listings){
      if(!record(entry))throw new Error("Invalid archived listing.");const id=safeId(entry.listingId);
      if(!id||seen.has(id)||entry.provider!==provider||entry.account!==account||date(entry.observedAt,now)!==observedAt||entry.origin!=="report"||entry.linkedProductId!==null)throw new Error("Conflicting archived listing identity.");seen.add(id);
      if(!Array.isArray(entry.orderIds)||entry.orderIds.some(id=>!safeId(id))||(kind==="orders"&&!entry.orderIds.length)||(kind==="active"&&entry.orderIds.length))throw new Error("Invalid archived order references.");
      const priceMinor=whole(entry.priceMinor);const quantity=whole(entry.quantity);
      listings.push({provider,account,listingId:id,marketplace:clean(entry.marketplace,100),title:clean(entry.title,1000),sku:clean(entry.sku,200),imageUrls:urls(entry.imageUrls),priceMinor:priceMinor&&priceMinor>0?priceMinor:null,currency:curr(entry.currency),quantity,status:kind==="orders"?"sale_signal":"active",observedAt,origin:"report",linkedProductId:null,orderIds:[...new Set(entry.orderIds as string[])]});
    }
    reports.push({provider,account,kind,observedAt,listings,rowCount:Math.max(listings.length,whole(r.rowCount)??0),notes:["Restored report evidence only; no live availability or paid order confirmed."]});
  }
  const matches=matchListings(catalog,[...stored,...reports.flatMap(r=>r.listings)]);const byKey=new Map(matches.map(m=>[m.key,m])),products=new Map(catalog.map(p=>[p.id,p]));const warnings:string[]=[],reviewMap=new Map<string,ReviewLink>(),draftMap=new Map<string,PublicationDraft>();
  for(const row of value.reviews){
    if(!record(row)||typeof row.listingKey!=="string"||typeof row.productId!=="string"||typeof row.evidence!=="string"||!date(row.reviewedAt,now))throw new Error("Invalid archived review.");
    const match=byKey.get(row.listingKey);if(!match||!products.has(row.productId)){warnings.push("A prior review no longer has the same listing or catalog ID; review again.");continue;}
    const review=reviewLink(match,catalog,row.productId,row.evidence,new Date(String(row.reviewedAt)));if(reviewMap.has(review.listingKey))throw new Error("Duplicate archived review identity.");reviewMap.set(review.listingKey,review);
  }
  const reviews=[...reviewMap.values()];
  for(const row of value.drafts){
    if(!record(row)||typeof row.productId!=="string"||typeof row.provider!=="string"||typeof row.account!=="string"||typeof row.action!=="string"||typeof row.title!=="string"||typeof row.description!=="string"||!date(row.reviewedAt,now))throw new Error("Invalid archived draft.");
    const product=products.get(row.productId);if(!product){warnings.push("A draft's catalog item is absent; prepare it again when identity is confirmed.");continue;}
    try{const draft=makePublicationDraft({product,provider:row.provider as PublicationDraft["provider"],account:row.account,action:row.action as PublicationDraft["action"],listingId:typeof row.listingId==="string"?row.listingId:"",title:row.title,description:row.description,price:typeof row.priceMinor==="number"?(row.priceMinor/100).toFixed(2):"",currency:typeof row.currency==="string"?row.currency:"",matches,reviews},now);draftMap.set(draft.id,draft);}catch{warnings.push("A saved draft conflicts with current data; it was not restored. Prepare it again after review.");}
  }
  return{reports,reviews,drafts:[...draftMap.values()],warnings};
}
