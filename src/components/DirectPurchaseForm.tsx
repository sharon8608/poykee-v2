"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {displayMoney} from "@/lib/concierge/negotiation-model";
import {validRequestId} from "@/lib/concierge/request-model";
export default function DirectPurchaseForm({ids,expectedCents}:{ids:string[];expectedCents:number}){
  const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function submit(){
    if(busy)return;
    setBusy(true);setError("");
    try{
      const r=await fetch("/api/negotiated-checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"catalogue_purchase",ids,expectedCents})});
      const result=await r.json();
      if(!r.ok||!validRequestId(result.id)){setError(result.error||"Unable to record your request.");return;}
      router.push("/negotiation/"+result.id);
    }catch{setError("Unable to record your request. Please try again.");}
    finally{setBusy(false);}
  }
  return <section className="min-w-0 self-start rounded border border-neutral-200 bg-white p-4 sm:p-6">
    <h2 className="text-xl">Purchase at listed price</h2><p className="mt-3 text-2xl">{displayMoney(expectedCents,"USD")}</p>
    <p className="mt-3 text-sm leading-6 text-neutral-600">This is the artwork subtotal. Shipping, duties and taxes are separate. We confirm the stock and final total first; no payment is taken now. If you already have an offer for these works, we open that request instead of creating a duplicate.</p>
    {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    <button type="button" disabled={busy} onClick={submit} className="mt-5 min-h-12 w-full rounded bg-[#344d40] px-4 font-medium text-white disabled:opacity-50">{busy?"Recording request…":"Request purchase"}</button>
  </section>;
}
