import "server-only";
import {createClient} from "@supabase/supabase-js";
import {requireAdmin} from "@/lib/auth/server";
import {getLiveProducts} from "@/lib/catalog";
import {readCompleteTable} from "@/lib/concierge/stock-store";
import {validRequestId} from "@/lib/concierge/request-model";
import {customerRecommendations,type CustomerPreference} from "./recommend";
const TABLE="poykee_customer_preferences";
const FIELDS="id,email,first_name,last_name,country,purchase_hints,source_rows,needs_review,consent_status";
function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key)throw new Error("Customer preferences unavailable");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
}
export async function listCustomers(){
 await requireAdmin();
 try{return await readCompleteTable<CustomerPreference>(db(),TABLE,FIELDS,["id"]);}catch{return null;}
}
export async function customerSelection(id:string){
 await requireAdmin();
 if(!validRequestId(id))return null;
 try{
  const result=await db().from(TABLE).select(FIELDS).eq("id",id).maybeSingle();
  if(result.error||!result.data)return null;
  const customer=result.data as CustomerPreference;
  const catalog=await getLiveProducts();
  return {customer,works:customerRecommendations(catalog,customer.purchase_hints)};
 }catch{return null;}
}
