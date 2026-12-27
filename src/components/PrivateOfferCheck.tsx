"use client";
import {useState,type FormEvent} from "react";
const reasons:Record<string,string>={
  invalid_offer:"The amount or artwork selection is invalid.",
  missing_or_stale_stock:"At least one work is not confirmed available within the last 24 hours.",
  missing_floor:"At least one work needs a valid private minimum.",
  currency_mismatch:"Private minimum currencies differ from the proposed amount. No conversion was made.",
  shipping_not_separated:"Separate shipping, duties and taxes before assessing the artwork amount.",
  below_private_limits:"This amount is below the combined private limits.",
  within_private_limits:"This amount is within the configured private limits. Human approval is still required."
};
export default function PrivateOfferCheck({id,amount,currency}:{id:string;amount:string;currency:"USD"|"EUR"}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[ok,setOk]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();const form=new FormData(event.currentTarget);setBusy(true);setMessage("");setOk(false);
    try{
      const response=await fetch("/api/admin/offer-check",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,amount:String(form.get("amount")||""),currency:form.get("currency"),excludesShippingAndTaxes:form.get("separate")==="on"})});
      const data=await response.json();
      setMessage(response.ok?(reasons[data.reason]||"Manual review required."):data.error||"Review unavailable.");
      setOk(response.ok&&data.reason==="within_private_limits");
    }catch{setMessage("Review unavailable. No quote was accepted.");}finally{setBusy(false);}
  }
  return <section className="mt-6 space-y-3 border-t border-neutral-200 pt-5">
    <h3 className="font-medium">Check a proposed lot against private rules</h3>
    <p className="text-sm leading-6 text-neutral-600">Checks current stock and minimums for all selected works. Read-only; not a final quote, sale or reservation.</p>
    <form onSubmit={submit} onChange={()=>{setMessage("");setOk(false);}}>
      <fieldset disabled={busy} className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <label className="min-w-0 text-sm font-medium">Artworks only<input name="amount" type="number" required min="0.01" max="1000000" step="0.01" defaultValue={amount} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/></label>
        <label className="text-sm font-medium">Currency<select name="currency" defaultValue={currency} className="mt-2 block min-h-12 rounded border border-neutral-300 px-3 text-base"><option>USD</option><option>EUR</option></select></label>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input name="separate" type="checkbox" className="size-5 shrink-0"/>Amount excludes shipping, duties and taxes.</label>
      <button disabled={busy} className="min-h-12 w-full rounded border border-[#171717] px-4 text-sm font-medium disabled:opacity-50">{busy?"Checking…":"Check private limits"}</button>
      </fieldset>
    </form>
    {message&&<p role="status" className={"rounded border p-3 text-sm "+(ok?"border-[#d6d6d6] bg-[#f3f3f3]":"border-amber-200 bg-amber-50")}>{message} Nothing sent or accepted.</p>}
  </section>;
}
