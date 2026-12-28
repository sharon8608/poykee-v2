import type {MetadataRoute} from "next";
import {getLiveProducts} from "@/lib/catalog";
import {seoCollections,selectCollection} from "@/lib/seo-collections";
import {isPreview} from "@/lib/preview-safety";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
  if(isPreview())return [];
  const root="https://poykee.com";
  const products=await getLiveProducts();
  const listed=products.filter(p=>p.visible&&p.inventory>0&&p.slug&&p.imageUrls.length);
  const bySlug=new Map(listed.map(p=>[p.slug,p]));
  return [...["","/products","/assistant","/about","/shipping","/contact","/collections",...seoCollections.filter(c=>selectCollection(products,c.kind).length>0).map(c=>"/collections/"+c.slug)].map(path=>({url:root+path})),...Array.from(bySlug.values()).map(p=>({url:root+"/products/"+encodeURIComponent(p.slug),images:[...new Set(p.imageUrls)].filter(url=>!/[<>&]/.test(url)).slice(0,10)}))];
}
