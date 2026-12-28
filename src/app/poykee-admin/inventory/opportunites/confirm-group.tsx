"use client";
import {useActionState,useRef,type ReactNode} from "react";
import {confirmPhysicalSelection,type ConfirmState} from "./actions";
import {confirmGallerySelection} from "../register/gallery-actions";
import {setDisplayedSelections} from "@/lib/inventory/sale-model";
const initial:ConfirmState={};
export default function ConfirmGroup({folder,children,eligible,returnTo,scope}:{folder:string;returnTo:string;children:ReactNode;eligible:boolean;scope?:"gallery"}){
 const [state,action,pending]=useActionState(scope==="gallery"?confirmGallerySelection:confirmPhysicalSelection,initial,returnTo);
 const formRef=useRef<HTMLFormElement>(null);
 function checkDisplayed(wanted:boolean){
  setDisplayedSelections(formRef.current,wanted);
 }
 return <form ref={formRef} action={action} className="mt-3">
   <input type="hidden" name="folder" value={folder}/>
   {eligible&&<div className="mb-2 flex flex-wrap gap-2">
    <button type="button" disabled={pending} onClick={()=>checkDisplayed(true)} className="min-h-11 rounded border px-3 text-sm">Tout cocher dans ce dossier (page affichée)</button>
    <button type="button" disabled={pending} onClick={()=>checkDisplayed(false)} className="min-h-11 rounded border px-3 text-sm">Tout décocher dans ce dossier</button>
   </div>}
   {children}
   {eligible&&<div className="mt-3 flex flex-wrap items-center gap-3 border-t pt-3">
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="checked_physically" required/>J’ai vérifié physiquement les œuvres sélectionnées dans ce dossier.</label>
    <button disabled={pending} className="min-h-11 rounded bg-neutral-950 px-4 text-sm text-white">Confirmer la disponibilité des œuvres sélectionnées</button>
   </div>}
   {state.error&&<p role="alert" className="mt-2 text-sm text-red-800">{state.error}</p>}
   {state.count!==undefined&&<p role="status" className="mt-2 text-sm">{state.count ? state.count+" confirmation(s) enregistrée(s) dans le registre privé." : "Aucune nouvelle confirmation."} Aucune annonce modifiée.</p>}
 </form>;
}
