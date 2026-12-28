import type { Product } from "./products";
import {documentedSizeCm} from "./dimensions.ts";

export const categories = [
  { label: "All Works", value: "" },
  { label: "Paintings", value: "paintings" },
  { label: "Drawings", value: "drawings" },
  { label: "Prints", value: "prints" },
  { label: "Photography", value: "photography" },
  { label: "Jewelry", value: "jewelry" },
];

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchesCategory(collections: string[], category: string) {
  if (!category) return true;
  const text = normalized(collections.join(" "));
  switch (category) {
    case "paintings": return /painting|peinture/.test(text);
    case "drawings": return /drawing|watercolo[u]?r|pastel|dessin|aquarelle/.test(text);
    case "prints": return /print|etching|engraving|lithograph|gravure|estampe/.test(text);
    case "photography": return /photo|cdv/.test(text);
    case "jewelry": return /jewel|bijou|brooch|necklace|bracelet|earring/.test(text);
    default: return true;
  }
}

export type CatalogSort="default"|"price-asc"|"price-desc"|"size-asc";
export function catalogSort(value:string):CatalogSort {
  return value==="price-asc"||value==="price-desc"||value==="size-asc"?value:"default";
}
export function maxSizeCm(value:string,unit:string):number|null{
  if(!/^\d{1,3}(?:[.,]\d{1,3})?$/.test(value))return null;
  const size=Number(value.replace(",","."))*(unit==="in"?2.54:1);
  return Number.isFinite(size)&&size>0&&size<=1000?size:null;
}
export function filterCatalog(products: Product[], query: string, category: string, min: number | null, max: number | null, sizeLimit:number|null=null, sort:CatalogSort="default") {
  const terms = normalized(query).split(" ").filter(Boolean);
  const lengths=new Map<string,number>();
  const longest=(p:Product)=>{if(!lengths.has(p.id)){const size=documentedSizeCm(p.description);lengths.set(p.id,size?Math.max(size.first,size.second):Infinity);}return lengths.get(p.id)!;};
  const results=products.filter(product => {
    if (!matchesCategory(product.collection, category)) return false;
    if (min !== null && product.price < min || max !== null && product.price > max) return false;
    if(sizeLimit!==null&&longest(product)>sizeLimit)return false;
    const haystack = normalized([product.name, product.description, ...product.collection, product.sku].join(" "));
    return terms.every(term => haystack.includes(term));
  });
  if(sort==="price-asc")results.sort((a,b)=>(a.price>0?a.price:Infinity)-(b.price>0?b.price:Infinity));
  if(sort==="price-desc")results.sort((a,b)=>b.price-a.price);
  if(sort==="size-asc")results.sort((a,b)=>longest(a)-longest(b));
  return results;
}
