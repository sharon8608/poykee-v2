"use server";
import {headers} from "next/headers";
import {revalidatePath} from "next/cache";
import {requireAdmin} from "@/lib/auth/server";
import {getAdminSupabase} from "@/lib/supabase";
import {previewLocked} from "@/lib/preview-safety";
import {browseRegister,historyFor} from "@/lib/inventory/register-store";
import {inventoryPath} from "@/lib/inventory/browse-model";
import {registerFilters} from "@/lib/inventory/register-v2";
import {issueCorrection,readCorrection} from "@/lib/inventory/correction-token";
import {sameAdminOrigin,validField,validRef,validInlineField,validInlineValue,type InlineResult,type CorrectionState,type CorrectionIntent} from "@/lib/inventory/correction-model";

const fail=(error:string):CorrectionState=>({error});
const take=(form:FormData,key:string)=>{const x=form.get(key);return typeof x==="string"?x.trim():""};
export async function correctInventory(_:CorrectionState,f:FormData):Promise<CorrectionState>{
 const actor=await requireAdmin(),h=await headers();
 if(previewLocked()||!sameAdminOrigin(h.get("origin"),h.get("host")))return fail("Origine non autorisée. Recharge la page.");
 const mode=take(f,"mode");
 try{
  const db=await getAdminSupabase();
  if(mode==="apply"){
   const i=readCorrection(take(f,"token"),actor.id);
   if(!i||!validRef(i.ref)||!validField(i.field))return fail("Simulation expirée ou invalide. Refais la simulation.");
   const {error,data}=await db.rpc(correctionRpc(i.field),args(i,false));
   if(error||stateIsNot(data,"applied"))return fail("Correction refusée ou fiche modifiée depuis la simulation. Recharge la fiche.");
   revalidatePath(inventoryPath);
   return {done:true,notice:"Correction enregistrée dans le registre privé. Aucune annonce modifiée."};
  }
  if(mode!=="preview")return fail("Action inconnue.");
  const ref=take(f,"ref"),source=take(f,"source");
  if(!validRef(ref)||source.length<8||source.length>300)return fail("Indique une référence et une source de 8 à 300 caractères.");
  let field=take(f,"field"),value:string|null=take(f,"value");
  const rawRevert=take(f,"reverts");let reverts:number|undefined;
  if(rawRevert){
   if(!/^\d{1,15}$/.test(rawRevert))return fail("Historique invalide.");
   reverts=Number(rawRevert);
   const prior=(await historyFor(ref))?.find(x=>String(x.id)===rawRevert);
   if(!prior)return fail("Cette correction n’appartient pas à la fiche.");
   field=prior.field;value=prior.old_value??null;
  }
  if(!validField(field)||(!reverts&&!value)||value!=null&&value.length>300)return fail("Le champ ou la nouvelle valeur n’est pas autorisé.");
  const row=(await browseRegister(registerFilters({q:ref,limit:"25"})))?.rows.find(r=>r.ref===ref);
  if(!row?.can_correct)return fail("Fiche introuvable ou source non disponible.");
  const expected=row[field]??null;
  if(expected===value)return fail("La fiche possède déjà cette valeur.");
  const i={actor:actor.id,ref,field,expected,value,source,reverts,until:Date.now()+10*60*1000};
  const {error,data}=await db.rpc(correctionRpc(i.field),args(i,true));
  if(error||stateIsNot(data,"preview"))return fail("La simulation n’a pas été acceptée; aucune modification.");
  return {token:issueCorrection(i),field,old:expected,value,notice:"Simulation seulement. Vérifie et confirme pour enregistrer."};
 }catch{return fail("Registre indisponible. La correction n’a pas été confirmée.");}
}
function args(i:CorrectionIntent,preview:boolean){
 return {p_ref:i.ref,p_field:i.field,p_expected:i.expected,p_value:i.value,p_source:i.source,p_actor:i.actor,p_preview:preview,...(i.reverts?{p_reverts:i.reverts}:{})};
}
function stateIsNot(x:unknown,state:string){
 return typeof x!=="object" || x===null || !("state" in x) || x.state!==state;
}

const correctionRpc=(field:string)=>field==="physical_reference"?"poykee_inventory_correct_v2":"poykee_inventory_correct";
export async function autosaveInventoryField(f:FormData):Promise<InlineResult>{
 const actor=await requireAdmin(),h=await headers();
 if(previewLocked()||!sameAdminOrigin(h.get("origin"),h.get("host")))return {state:"error",error:"Origine non autorisée. Recharge la page."};
 const ref=take(f,"ref"),field=take(f,"field"),value=take(f,"value"),raw=f.get("expected");
 let expected:unknown;
 if(typeof raw==="string"&&raw.length<=1802){try{expected=JSON.parse(raw);}catch{}}
 if(!validRef(ref)||ref.length>72||!validInlineField(field)||!validInlineValue(value)||(expected!==null&&(typeof expected!=="string"||expected.length>300))){
  return {state:"error",error:"Renseigne une valeur valide. Pour retirer une correction, utilise l’historique."};
 }
 try{
  const db=await getAdminSupabase();
  const {error,data}=await db.rpc(correctionRpc(field),{
   p_ref:ref,p_field:field,p_expected:expected,p_value:value,p_actor:actor.id,
   p_source:"Saisie directe dans le registre privé Poykee",p_preview:false,
  });
  if(!error&&!stateIsNot(data,"applied"))return {state:"saved",value};
  if(!error&&!stateIsNot(data,"unchanged"))return {state:"unchanged",value};
  return {state:"error",error:"Non enregistré : registre indisponible ou champ modifié ailleurs. Vérifie avant de réessayer."};
 }catch{return {state:"error",error:"Non enregistré. Réessaie lorsque le registre est disponible."};}
}
