import "server-only";
import {createClient} from "@supabase/supabase-js";
import {getLiveProducts} from "@/lib/catalog";
import {getConciergeProducts,verifiedStockEnabled,readCompleteTable} from "./stock-store";
import type {Facts} from "./conversation";
export async function conversationInventory(){
  // Discovery is read-only. Published works are not proof of physical stock,
  // and only independently verified works can ever enter negotiation.
  let verified=false;
  const products=verifiedStockEnabled()?await getConciergeProducts().then(p=>{verified=true;return p;}).catch(()=>getLiveProducts()):await getLiveProducts();
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
  let facts:Facts[]=[];
  if(url&&key){
    const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
    const raw=await readCompleteTable<Facts>(client,"product_metadata","product_id,width_cm,height_cm,technique,artist,period,subject",["product_id"]).catch(()=>[]);
    const ids=new Set(products.map(p=>p.id));
    facts=raw.filter(f=>ids.has(f.product_id)).map(f=>({...f,width_cm:f.width_cm===null?null:Number(f.width_cm),height_cm:f.height_cm===null?null:Number(f.height_cm)}));
  }
  return{products,facts,verified};
}
