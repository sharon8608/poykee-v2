import "server-only";
import {createClient} from "@supabase/supabase-js";
import {getConciergeProducts,verifiedStockEnabled,readCompleteTable} from "./stock-store";
import type {Facts} from "./conversation";
export async function conversationInventory(){
  // Unlike the informational finder, the sales assistant never falls back to
  // publicly-listed inventory when physical stock validation is disabled.
  if(!verifiedStockEnabled())return null;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;if(!url||!key)return null;
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
  const [products,raw]=await Promise.all([getConciergeProducts(),readCompleteTable<Facts>(client,"product_metadata","product_id,width_cm,height_cm,technique,artist,period,subject",["product_id"])]);
  const ids=new Set(products.map(p=>p.id));
  const facts=raw.filter(f=>ids.has(f.product_id)).map(f=>({...f,width_cm:f.width_cm===null?null:Number(f.width_cm),height_cm:f.height_cm===null?null:Number(f.height_cm)}));
  return{products,facts};
}
