import type {MetadataRoute} from "next";
import {getLiveProducts} from "@/lib/catalog";
import {isPreview} from "@/lib/preview-safety";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
  if(isPreview())return [];
  const root="https://poykee.com";
  const products=await getLiveProducts();
  const slugs=[...new Set(products.filter(p=>p.visible&&p.inventory>0&&p.slug&&p.imageUrls.length).map(p=>p.slug))];
  return [...["","/products","/assistant","/about","/shipping","/contact"].map(path=>({url:root+path})),...slugs.map(slug=>({url:root+"/products/"+encodeURIComponent(slug)}))];
}
