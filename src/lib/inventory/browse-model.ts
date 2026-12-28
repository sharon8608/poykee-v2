export const inventoryPath = "/poykee-admin/inventory/register";
export const missingLabels = {artist:"Artiste", period:"Époque", technique:"Technique", dimensions:"Dimensions", emplacement:"Emplacement", support:"Support", physical_reference:"Référence physique"} as const;
const sizes = [25, 50, 100, 200];
type Params = Record<string, string | string[] | undefined>;

export function inventoryFilters(params: Params) {
  const one = (key: string) => typeof params[key] === "string" ? params[key] : "";
  const country = one("stock"), missing = one("missing"), requestedSize = Number(one("limit"));
  const limit = sizes.includes(requestedSize) ? requestedSize : 50;
  const n = one("page");
  const page = /^\d{1,5}$/.test(n) ? Math.max(1, Math.min(5000, Number(n))) : 1;
  return { country: country === "IL" || country === "FR" ? country : null,
    query: one("q").trim().slice(0, 120),
    missing: Object.hasOwn(missingLabels,missing) ? missing as keyof typeof missingLabels : null, limit, page };
}
export function inventoryUrl(filters: ReturnType<typeof inventoryFilters>, page: number) {
  const params = new URLSearchParams();
  if (filters.country) params.set("stock", filters.country);
  if (filters.query) params.set("q", filters.query);
  if (filters.missing) params.set("missing", filters.missing);
  if (filters.limit !== 50) params.set("limit", String(filters.limit));
  if (page > 1) params.set("page", String(page));
  return inventoryPath + (params.size ? "?" + params : "");
}

export function verifiedOfferUrl(value: string | null): string | null {
  if (!value || value.length > 1500) return null;
  try {
    const u=new URL(value);
    if (u.protocol!=="https:" || u.username || u.password || u.port) return null;
    const h=u.hostname.replace(/^www\./,"");
    if (/^ebay\.(com|fr|de|it|es|co\.uk|ca|com\.au)$/.test(h) && /^\/itm\/(?:[^/]+\/)?\d{12}\/?$/.test(u.pathname)) {
      return u.origin + u.pathname;
    }
    if (h==="etsy.com" && /^\/listing\/\d+(?:\/[^/]+)?\/?$/.test(u.pathname)) return u.origin + u.pathname;
    if ((h==="poykee.com" || h==="poykee-v2.vercel.app") && /^\/products?\/[^/]+\/?$/.test(u.pathname)) return u.origin + u.pathname;
  } catch {}
  return null;
}

export type InventoryOffer = {canal: string; id_offre: string; compte?: string|null; marche?: string|null; url?: string|null; titre?: string|null};
export type InventoryEntry = {ref:string; stock:string; emplacement?:string|null; titre?:string|null; artist?:string|null; period?:string|null; technique?:string|null; dimensions?:string|null; product_id?:string|null; status?:string|null; missing:string[]; offers:InventoryOffer[]};
export type InventoryPage = {total:number; rows:InventoryEntry[]};
export function checkedInventoryPage(input:unknown): InventoryPage|null {
  if (typeof input!=="object" || !input) return null;
  const page=input as InventoryPage;
  const maybeText=(x:unknown)=>x===undefined||x===null||typeof x==="string";
  return Number.isSafeInteger(page.total)&&page.total>=0&&Array.isArray(page.rows)&&page.rows.length<=200&&page.total>=page.rows.length&&
    page.rows.every(r=>r&&typeof r.ref==="string"&&typeof r.stock==="string"&&
    [r.emplacement,r.titre,r.artist,r.period,r.technique,r.dimensions,r.product_id,r.status].every(maybeText)&&
    Array.isArray(r.missing)&&r.missing.every(m=>typeof m==="string")&&Array.isArray(r.offers)&&
    r.offers.every(o=>o&&typeof o.canal==="string"&&typeof o.id_offre==="string"&&[o.compte,o.marche,o.url,o.titre].every(maybeText))) ? page : null;
}
