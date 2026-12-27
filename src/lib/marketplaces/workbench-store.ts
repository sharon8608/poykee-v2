import "server-only";
import {getAdminSupabase} from "@/lib/supabase";
import {readCompleteTable} from "@/lib/concierge/stock-store";
import {normalizeCatalog,normalizeStoredListing,type CatalogRecord,type Listing} from "./workbench";

/** Complete, explicitly selected administrative read; tokens and customer data are excluded. */
export async function getMarketplaceWorkbench():Promise<{catalog:CatalogRecord[];listings:Listing[];loadedAt:string}> {
  const client=await getAdminSupabase();
  const [products,metadata,rawListings]=await Promise.all([
    readCompleteTable<Record<string,unknown>>(client,"products","id,slug,title,sku,description,price,image_url,published,inventory,category",["id"]),
    readCompleteTable<Record<string,unknown>>(client,"product_metadata","product_id,image_urls",["product_id"]),
    readCompleteTable<Record<string,unknown>>(client,"marketplace_listings","provider,account_id,listing_id,marketplace,title,sku,image_urls,price,currency,quantity,status,last_synced_at,product_id",["provider","account_id","listing_id"]),
  ]);
  const metaByProduct=new Map<string,Record<string,unknown>>();
  for(const row of metadata){if(typeof row.product_id!=="string"||metaByProduct.has(row.product_id))throw new Error("Invalid catalog metadata identity");metaByProduct.set(row.product_id,row);}
  const now=new Date();
  const catalog=products.map(p=>normalizeCatalog(p,typeof p.id==="string"?metaByProduct.get(p.id):undefined));
  const listings=rawListings.map(l=>normalizeStoredListing(l,now));
  if(catalog.some(p=>!p)||listings.some(l=>!l))throw new Error("Incomplete or invalid marketplace read; no reconciliation performed");
  return{catalog:catalog as CatalogRecord[],listings:listings as Listing[],loadedAt:now.toISOString()};
}
