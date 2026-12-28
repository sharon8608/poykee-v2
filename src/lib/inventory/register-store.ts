import "server-only";
import {getAdminSupabase} from "@/lib/supabase";
import {checkedRegister,registerFilters,registerRpcStatus} from "./register-v2";

export async function browseRegister(f:ReturnType<typeof registerFilters>){
 const db=await getAdminSupabase();
 const {data,error}=await db.rpc("poykee_inventory_browse_v2",{
  p_country:f.country,p_query:f.query||null,p_missing:f.missing,p_folder:f.folder||null,p_status:registerRpcStatus(f.status),
  p_marketplace:f.marketplace,p_availability:f.availability,p_limit:f.limit,p_offset:(f.page-1)*f.limit});
 return error?null:checkedRegister(data);
}
export type Correction = {id:number;field:string;old_value:string|null;new_value:string|null;source:string;actor:string;corrected_at:string};
export type PublicCorrection=Omit<Correction,"actor">;
export async function historyFor(ref:string):Promise<PublicCorrection[]|null>{
 const db=await getAdminSupabase(); const {data,error}=await db.rpc("poykee_inventory_correction_history",{p_ref:ref});
 return error||!Array.isArray(data)?null:(data as Correction[]).map(x=>({id:x.id,field:x.field,old_value:x.old_value,new_value:x.new_value,source:x.source,corrected_at:x.corrected_at}));
}
export function trustedInventoryPhotoHost(){
 try{return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL||"").hostname}catch{return undefined}
}
