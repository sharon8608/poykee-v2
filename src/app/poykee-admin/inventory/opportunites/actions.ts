"use server";
import {headers} from "next/headers";
import {revalidatePath} from "next/cache";
import {requireAdmin} from "@/lib/auth/server";
import {getAdminSupabase} from "@/lib/supabase";
import {previewLocked} from "@/lib/preview-safety";
import {sameAdminOrigin} from "@/lib/inventory/correction-model";
import {confirmSelection,salePath} from "@/lib/inventory/sale-model";

export type ConfirmState={error?:string;count?:number};
export async function confirmPhysicalSelection(_:ConfirmState,form:FormData):Promise<ConfirmState>{
 const actor=await requireAdmin(),h=await headers();
 if(previewLocked()||!sameAdminOrigin(h.get("origin"),h.get("host")))return {error:"Origine non autorisée. Recharge la page."};
 const folder=form.get("folder");
 if(form.get("checked_physically")!=="on"||typeof folder!=="string")return {error:"Coche la confirmation physique avant d’enregistrer."};
 const x=confirmSelection(folder,form.getAll("refs"));
 if(!x)return {error:"Sélectionne 1 à 100 références distinctes dans ce dossier."};
 try{
  const db=await getAdminSupabase();
  const {data,error}=await db.rpc("poykee_sale_confirm",{p_refs:x.refs,p_folder:x.folder,p_actor:actor.id});
  const count=typeof data==="number"?data:data?.count;
  if(error||!Number.isSafeInteger(count)||count<0||count>x.refs.length)return {error:"La confirmation n’a pas abouti. Vérifie le dossier et actualise."};
  revalidatePath(salePath);
  return {count};
 }catch{return {error:"Le registre est indisponible. Aucune confirmation vérifiée."};}
}
