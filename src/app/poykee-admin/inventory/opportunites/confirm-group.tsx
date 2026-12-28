"use client";
import {useActionState,type ReactNode} from "react";
import {confirmPhysicalSelection,type ConfirmState} from "./actions";
const initial:ConfirmState={};
export default function ConfirmGroup({folder,children,eligible}:{folder:string;children:ReactNode;eligible:boolean}){
 const [state,action,pending]=useActionState(confirmPhysicalSelection,initial);
 return <form action={action} className="mt-3">
   <input type="hidden" name="folder" value={folder}/>
   {children}
   {eligible&&<div className="mt-3 flex flex-wrap items-center gap-3 border-t pt-3">
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="checked_physically" required/>J’ai vérifié physiquement les œuvres sélectionnées dans ce dossier.</label>
    <button disabled={pending} className="min-h-11 rounded bg-neutral-950 px-4 text-sm text-white">Confirmer la disponibilité des œuvres sélectionnées</button>
   </div>}
   {state.error&&<p role="alert" className="mt-2 text-sm text-red-800">{state.error}</p>}
   {state.count!==undefined&&<p role="status" className="mt-2 text-sm">{state.count ? state.count+" confirmation(s) enregistrée(s) dans le registre privé." : "Aucune nouvelle confirmation."} Aucune annonce modifiée.</p>}
 </form>;
}
