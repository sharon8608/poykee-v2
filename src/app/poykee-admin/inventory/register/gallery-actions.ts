"use server";
import {headers} from "next/headers";
import {revalidatePath} from "next/cache";
import {requireAdmin} from "@/lib/auth/server";
import {getAdminSupabase} from "@/lib/supabase";
import {previewLocked} from "@/lib/preview-safety";
import {sameAdminOrigin} from "@/lib/inventory/correction-model";
import {confirmSelection,salePath} from "@/lib/inventory/sale-model";
import {inventoryPath} from "@/lib/inventory/browse-model";
import type {ConfirmState} from "../opportunites/actions";

export async function confirmGallerySelection(_:ConfirmState,form:FormData):Promise<ConfirmState>{
 const actor=await requireAdmin(),h=await headers();
 if(previewLocked()||!sameAdminOrigin(h.get("origin"),h.get("host")))return {error:"Origine non autorisée. Recharge la page."};
 const folder=form.get("folder");
 if(typeof folder!=="string"||form.get("checked_physically")!=="on")return {error:"Confirme que tu as vérifié physiquement les œuvres cochées."};
 const x=confirmSelection(folder,form.getAll("refs"));
 if(!x||folder.length>300)return {error:"Sélectionne 1 à 100 œuvres distinctes dans le même dossier."};
 try{
  const db=await getAdminSupabase();
  const {data,error}=await db.rpc("poykee_inventory_gallery_confirm",{p_refs:x.refs,p_folder:x.folder,p_actor:actor.id});
  if(error||typeof data!=="number"||!Number.isSafeInteger(data)||data<0||data>x.refs.length)return {error:"Aucune confirmation validée. Recharge le dossier : une fiche, une annonce ou un emplacement peut avoir changé."};
  revalidatePath(inventoryPath);
  revalidatePath(salePath);
  return {count:data};
 }catch{return {error:"Registre indisponible. Aucune confirmation vérifiée."};}
}
