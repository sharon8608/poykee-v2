import "server-only";
import {getAdminSupabase} from "@/lib/supabase";
import {salesFilters,validatedSaleData} from "./sale-model";
export async function browseSaleOpportunities(f:ReturnType<typeof salesFilters>){
 const db=await getAdminSupabase();
 const args={p_country:f.country,p_folder:f.folder||null,p_state:f.state,p_limit:f.size,p_offset:(f.page-1)*f.size};
 const {data,error}=await db.rpc("poykee_sale_browse_channel",{...args,p_channel:f.channel});
 // The old RPC covers eBay USA only. Never show its rows under other channels.
 if(f.channel==="ebay_us"&&(error?.code==="PGRST202"||error?.code==="42883")){
  const fallback=await db.rpc("poykee_sale_browse",args);
  return fallback.error?null:validatedSaleData(fallback.data);
 }
 return error?null:validatedSaleData(data);
}
