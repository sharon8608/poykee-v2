import type { Product } from "../products";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_STOCK_MAX_AGE_DAYS = 7;
export type StockStatus = "available" | "reserved" | "sold" | "unverified";
export type StockRecord = {
  stock_ref: string;
  product_id: string | null;
  location: "FR" | "IL";
  status: StockStatus;
  checked_at: string;
  first_verified_at: string | null;
  catalog_linked_at: string | null;
  evidence_ref: string;
};
export type StockAssessment = {
  products: Product[];
  eligible: Map<string, StockRecord>;
  counts: { records: number; eligible: number; offline: number; unavailable: number; stale: number; invalid: number; conflict: number; notPublished: number };
};
export const STOCK_FIELDS = ["stock_ref","product_id","location","status","checked_at","first_verified_at","catalog_linked_at","evidence_ref"] as const;
const ID = /^[a-zA-Z0-9_-]{1,100}$/;
const DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
export const stockReference = (value: unknown) => typeof value === "string" && ID.test(value.trim()) ? value.trim().toUpperCase() : "";
export const validProductId = (value: unknown): value is string => typeof value === "string" && ID.test(value);
function timestamp(input: unknown): number | null {
  if (typeof input !== "string" || !DATE.test(input)) return null;
  // Date.parse normalises impossible calendar dates (e.g. February 31).
  const year=Number(input.slice(0,4)),month=Number(input.slice(5,7)),day=Number(input.slice(8,10));
  const leap=year%4===0&&(year%100!==0||year%400===0);
  const monthLengths=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  if(month<1||month>12||day<1||day>monthLengths[month-1]||
    Number(input.slice(11,13))>23||Number(input.slice(14,16))>59||Number(input.slice(17,19))>59)return null;
  const time = Date.parse(input);
  return Number.isFinite(time) ? time : null;
}
function nullable(value: unknown) { return value === "" || value === null; }
export function validateStockRow(raw: unknown, now: Date): StockRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string,unknown>;
  const ref = stockReference(row.stock_ref);
  const productId = nullable(row.product_id) ? null : row.product_id;
  const location = row.location, status = row.status;
  const checked = timestamp(row.checked_at);
  const first = nullable(row.first_verified_at) ? null : timestamp(row.first_verified_at);
  const linked = nullable(row.catalog_linked_at) ? null : timestamp(row.catalog_linked_at);
  const time = now.getTime();
  if (!Number.isFinite(time) || !ref || (productId!==null&&!validProductId(productId)) ||
    (location!=="FR"&&location!=="IL") || typeof status!=="string" || !["available","reserved","sold","unverified"].includes(status) ||
    checked===null || checked>time ||
    (!nullable(row.first_verified_at)&&first===null) || (!nullable(row.catalog_linked_at)&&linked===null) ||
    (first!==null&&first>checked) || (linked!==null&&linked>time) ||
    (productId!==null&&linked===null) || (productId===null&&linked!==null) ||
    typeof row.evidence_ref!=="string" || row.evidence_ref.length>300 ||
    (status==="available"&&(first===null||!row.evidence_ref.trim()))) return null;
  return {stock_ref:ref,product_id:productId as string|null,location,status:status as StockStatus,
    checked_at:new Date(checked).toISOString(),first_verified_at:first===null?null:new Date(first).toISOString(),
    catalog_linked_at:linked===null?null:new Date(linked).toISOString(),evidence_ref:row.evidence_ref.trim()};
}
export function stockMaxAgeDays(value: string | undefined) {
  if(value===undefined||value==="")return DEFAULT_STOCK_MAX_AGE_DAYS;
  if(!/^\d+$/.test(value)||Number(value)<1||Number(value)>30)throw new Error("Invalid stock age configuration");
  return Number(value);
}
function countsBy(values: string[]) {
  const counts=new Map<string,number>();
  for(const key of values)if(key)counts.set(key,(counts.get(key)||0)+1);
  return counts;
}
export function assessVerifiedStock(products: Product[], rows: unknown[], now: Date, maxAgeDays=DEFAULT_STOCK_MAX_AGE_DAYS): StockAssessment {
  if(!Number.isFinite(now.getTime())||!Number.isInteger(maxAgeDays)||maxAgeDays<1||maxAgeDays>30)throw new Error("Invalid stock assessment configuration");
  // Detect duplicate identities even when one conflicting row is malformed.
  const rawRows=rows.map(row=>row&&typeof row==="object"&&!Array.isArray(row)?row as Record<string,unknown>:{});
  const refs=countsBy(rawRows.map(row=>stockReference(row.stock_ref)));
  const ids=countsBy(rawRows.map(row=>validProductId(row.product_id)?row.product_id:""));
  const counts={records:rows.length,eligible:0,offline:0,unavailable:0,stale:0,invalid:0,conflict:0,notPublished:0};
  const catalogCounts=countsBy(products.map(p=>p.id));
  const catalog=new Map(products.filter(p=>p.visible&&p.inventory>0&&p.imageUrls.length>0&&catalogCounts.get(p.id)===1).map(p=>[p.id,p]));
  const eligible=new Map<string,StockRecord>();
  for(const raw of rawRows){
    const ref=stockReference(raw.stock_ref);
    const id=validProductId(raw.product_id)?raw.product_id:"";
    if((refs.get(ref)||0)>1||(ids.get(id)||0)>1||(catalogCounts.get(id)||0)>1){counts.conflict++;continue;}
    const row=validateStockRow(raw,now);
    if(!row){counts.invalid++;continue;}
    if(row.status!=="available"){counts.unavailable++;continue;}
    if(now.getTime()-Date.parse(row.checked_at)>maxAgeDays*DAY_MS){counts.stale++;continue;}
    if(!row.product_id){counts.offline++;continue;}
    if(!catalog.has(row.product_id)){counts.notPublished++;continue;}
    eligible.set(row.product_id,row);
  }
  const selected=products.filter(product=>eligible.has(product.id));
  counts.eligible=selected.length;
  return {products:selected,eligible,counts};
}
// A work can be newly matched after a verified offline work is linked to the
// catalog. Re-importing the same record must not reset either first date.
export function newlyLinkedOrVerifiedAt(row: StockRecord) {
  if(!row.first_verified_at||!row.catalog_linked_at)return null;
  return Math.max(Date.parse(row.first_verified_at),Date.parse(row.catalog_linked_at));
}
