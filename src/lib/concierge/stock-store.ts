import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { getLiveProducts } from "@/lib/catalog";
import { requireAdmin } from "@/lib/auth/server";
import { assessVerifiedStock, STOCK_FIELDS, stockMaxAgeDays } from "./verified-stock";

export const STOCK_TABLE="poykee_verified_stock";
export const REVIEW_TABLE="poykee_trade_match_reviews";
const PAGE_SIZE=500;
const MAX_ROWS=50000;
export function verifiedStockEnabled(){return process.env.POYKEE_VERIFIED_STOCK_ENABLED==="true";}
export function configuredStockAge(){return stockMaxAgeDays(process.env.POYKEE_VERIFIED_STOCK_MAX_AGE_DAYS);}
function database(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
  if(!url||!key)throw new Error("Verified stock unavailable");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
}
// All reads are paginated; failure or excessive size never silently returns a
// partial registry. Only public Product DTOs leave the stock gate.
export async function readCompleteTable<T>(client:ReturnType<typeof database>,table:string,columns:string,order:readonly string[]):Promise<T[]>{
  const rows:T[]=[];
  for(let offset=0;offset<=MAX_ROWS;offset+=PAGE_SIZE){
    let query=client.from(table).select(columns);
    for(const field of order)query=query.order(field,{ascending:true});
    const result=await query.range(offset,offset+PAGE_SIZE-1);
    if(result.error||!Array.isArray(result.data))throw new Error("Registry read failed");
    rows.push(...result.data as unknown as T[]);
    if(rows.length>MAX_ROWS)throw new Error("Registry exceeds safe row limit");
    if(result.data.length<PAGE_SIZE)return rows;
  }
  throw new Error("Registry exceeds safe row limit");
}
const currentAssessment=cache(async()=>{
  if(!verifiedStockEnabled())throw new Error("Verified stock is not enabled");
  const [catalog,rows]=await Promise.all([getLiveProducts(),readCompleteTable<unknown>(database(),STOCK_TABLE,STOCK_FIELDS.join(","),["stock_ref"])]);
  return assessVerifiedStock(catalog,rows,new Date(),configuredStockAge());
});
export const getConciergeProducts=cache(async()=>{
  if(!verifiedStockEnabled())return getLiveProducts();
  return (await currentAssessment()).products;
});
export async function getAdminStockAssessment(){
  await requireAdmin();
  return currentAssessment();
}
