"use client";

import {useId,useRef,useState} from "react";
import {correctionLabels,type InlineField,type InlineResult} from "@/lib/inventory/correction-model";
import {autosaveInventoryField} from "./actions";

export function InlineInventoryField({rowRef,field,initialValue}:{rowRef:string;field:InlineField;initialValue?:string|null}){
 const id=useId(),[value,setValue]=useState(initialValue??""),[result,setResult]=useState<InlineResult|null>(null),[pending,setPending]=useState(false);
 const persisted=useRef(initialValue??null);
 const saving=useRef(false);
 async function save(){
  const next=value.trim();
  if(saving.current||next===(persisted.current??""))return;
  if(!next){setResult({state:"error",error:"Pour rétablir une ancienne valeur, utilise l’historique."});return;}
  saving.current=true;setPending(true);setResult(null);
  const f=new FormData();f.set("ref",rowRef);f.set("field",field);f.set("value",next);f.set("expected",JSON.stringify(persisted.current));
  try{
   const response=await autosaveInventoryField(f);
   setResult(response);
   if(response.state!=="error"){persisted.current=response.value;setValue(response.value);}
  }catch{setResult({state:"error",error:"Non enregistré. Vérifie la connexion avant de réessayer."});}
  finally{saving.current=false;setPending(false);}
 }
 return <div className="mt-1 min-w-28">
  <label htmlFor={id} className="text-xs text-neutral-700">{correctionLabels[field]}</label>
  <input id={id} value={value} readOnly={pending} maxLength={300} onChange={e=>{setValue(e.target.value);setResult(null);}}
   onBlur={()=>void save()} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}}
   aria-describedby={id+"-state"} placeholder="Non renseigné" className="block min-h-9 w-full rounded border border-neutral-300 px-2 text-sm"/>
  <div id={id+"-state"} aria-live="polite" className="text-xs">
   {pending?"Enregistrement…":result?.state==="error"?<span className="text-red-800">{result.error}</span>:result?"Enregistré dans le registre":null}
  </div>
 </div>;
}
