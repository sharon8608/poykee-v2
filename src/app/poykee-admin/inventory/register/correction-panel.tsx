"use client";
import {useActionState} from "react";
import {correctInventory} from "./actions";
import {correctionLabels,type CorrectionState} from "@/lib/inventory/correction-model";
import type {PublicCorrection} from "@/lib/inventory/register-store";

const control="min-h-11 w-full rounded border border-neutral-300 bg-white px-3 text-sm";
const empty:CorrectionState={};
export default function CorrectionPanel({rowRef,events,allowPhysicalReference=false}:{rowRef:string;events:PublicCorrection[]|null;allowPhysicalReference?:boolean}){
 const [state,action,pending]=useActionState(correctInventory,empty);
 return <section className="my-5 rounded-xl border bg-white p-5" id="correction">
   <h2 className="text-lg font-medium">Correction privée · {rowRef}</h2>
   <p className="mt-1 text-sm text-neutral-600">La modification reste dans le registre. Aucune annonce n’est publiée ou modifiée.</p>
   {state.error&&<p role="alert" className="my-3 text-sm text-red-800">{state.error}</p>}
   {state.notice&&<p role="status" className="my-3 text-sm">{state.notice}</p>}
   {state.token&&state.field&&<form action={action} className="my-4 space-y-2 rounded border bg-neutral-50 p-4">
    <input type="hidden" name="mode" value="apply"/><input type="hidden" name="token" value={state.token}/>
    <p className="text-sm">{correctionLabels[state.field]} : <del>{state.old??"Non renseigné"}</del> → <strong>{state.value??"Non renseigné"}</strong></p>
    <button disabled={pending} className="min-h-11 rounded bg-neutral-950 px-4 text-sm text-white">Confirmer cette correction</button>
   </form>}
   <form action={action} className="mt-4 grid gap-3 sm:grid-cols-3">
    <input type="hidden" name="mode" value="preview"/><input type="hidden" name="ref" value={rowRef}/>
    <label className="text-sm">Champ<select name="field" className={control}>{Object.entries(correctionLabels).filter(([k])=>k!=="physical_reference"||allowPhysicalReference).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label className="text-sm">Nouvelle valeur<input name="value" required maxLength={300} className={control}/></label>
    <label className="text-sm">Source / motif<input name="source" required minLength={8} maxLength={300} className={control}/></label>
    <button disabled={pending} className="min-h-11 w-fit rounded border px-4 text-sm">Simuler</button>
   </form>
   <h3 className="mt-5 font-medium">Historique</h3>
   {events===null?<p className="text-sm">Historique indisponible.</p>:!events.length?<p className="text-sm">Aucune correction enregistrée.</p>:
    <ol className="mt-2 space-y-3">{events.map(x=><li key={x.id} className="rounded border p-3 text-sm">
     <p><strong>{x.field in correctionLabels?correctionLabels[x.field as keyof typeof correctionLabels]:x.field}</strong> · {x.corrected_at}</p>
     <p>{x.old_value??"Non renseigné"} → {x.new_value??"Non renseigné"} · {x.source}</p>
     <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="mode" value="preview"/><input type="hidden" name="ref" value={rowRef}/><input type="hidden" name="reverts" value={x.id}/>
      <label>Motif du rétablissement<input name="source" required minLength={8} maxLength={300} className={control}/></label>
      <button disabled={pending} className="min-h-11 rounded border px-3">Simuler le retour à l’ancienne valeur</button>
     </form>
    </li>)}</ol>}
 </section>;
}
