import "server-only";
import {getAdminSupabase} from "@/lib/supabase";
import {salesFilters,validatedSaleData} from "./sale-model";
export async function browseSaleOpportunities(f:ReturnType<typeof salesFilters>){
 const db=await getAdminSupabase();
 const {data,error}=await db.rpc("poykee_sale_browse",{p_country:f.country,p_folder:f.folder||null,p_state:f.state,p_limit:f.size,p_offset:(f.page-1)*f.size});
 return error?null:validatedSaleData(data);
}
