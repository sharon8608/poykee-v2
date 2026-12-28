import "server-only";
import {createClient} from "@supabase/supabase-js";
import {requireTrade} from "@/lib/auth/server";
import {validRequestId} from "@/lib/concierge/request-model";
import {ORDER_LABELS,type Order,type OrderStatus} from "./model";
type Purchase=Pick<Order,"id"|"session_id"|"item_names"|"currency"|"total_cents"|"status"|"created_at"|"paid_at">;
export async function listMyTradePurchases():Promise<Purchase[]|null>{
 const actor=await requireTrade();
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key)return null;
 try{
   const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
   // Owner and trade profile from the authenticated session. Never expose
   // provider references, bank details, delivery addresses or private floors.
   const response=await db.from("poykee_orders").select("id,session_id,item_names,currency,total_cents,status,created_at,paid_at").eq("owner_id",actor.id).eq("profile","trade").order("created_at",{ascending:false}).limit(100);
   if(response.error||!Array.isArray(response.data))return null;
   return (response.data as unknown as Purchase[]).filter(p=>validRequestId(p.id)&&validRequestId(p.session_id)&&Array.isArray(p.item_names)&&Number.isSafeInteger(p.total_cents)&&(p.currency==="USD"||p.currency==="EUR")&&Object.hasOwn(ORDER_LABELS,p.status as OrderStatus));
 }catch{return null;}
}
