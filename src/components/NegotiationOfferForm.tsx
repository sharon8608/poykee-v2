"use client";
import {useState,useRef,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import type {NegotiationCurrency,NegotiationSession} from "@/lib/concierge/negotiation-model";
import {displayMoney} from "@/lib/concierge/negotiation-model";
export default function NegotiationOfferForm({ids,session,lastOffer,counter}:{ids:string[];session?:NegotiationSession;lastOffer?:number;counter?:number|null}){
  const [amount,setAmount]=useState("");
  const [currency,setCurrency]=useState<NegotiationCurrency>(session?.currency??"USD");
  const [separate,setSeparate]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const key=useRef<{value:string;fingerprint:string}|null>(null);
  const router=useRouter();
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy)return;
    setBusy(true);setError("");
    try{
      const fingerprint=JSON.stringify({ids,currency,amount,sessionId:session?.id??null,revision:session?.revision??0});
      if(!key.current||key.current.fingerprint!==fingerprint)key.current={value:crypto.randomUUID(),fingerprint};
      const response=await fetch("/api/negotiation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        action:"offer",key:key.current.value,sessionId:session?.id??null,revision:session?.revision??0,ids,currency,amount,separate
      })});
      const result=await response.json();
      if(!response.ok){setError(result.error||"Unable to submit your offer.");return;}
      router.replace("/negotiation/"+encodeURIComponent(result.id));router.refresh();setAmount("");setSeparate(false);
    }catch{setError("Unable to submit your offer. You can safely retry.");}finally{setBusy(false);}
  }
  return <form onSubmit={submit} className="space-y-4 rounded border border-neutral-200 bg-white p-4 sm:p-6">
    <h2 className="text-xl font-medium">{session?"Make a revised offer":"Make an offer"}</h2>
    {counter!=null&&<button type="button" disabled={busy} onClick={()=>setAmount((counter/100).toFixed(2))} className="min-h-11 rounded border border-[#344d40] px-4 text-sm font-medium">Use suggested amount: {displayMoney(counter,currency)}</button>}
    <fieldset disabled={busy} className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <label className="min-w-0 text-sm font-medium">Total for {ids.length===1?"this artwork":`all ${ids.length} artworks`}
          <input type="number" inputMode="decimal" required min={lastOffer!=null?((lastOffer+1)/100).toFixed(2):"0.01"} max="1000000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/>
        </label>
        <label className="text-sm font-medium">Currency
          <select value={currency} disabled={Boolean(session)} onChange={e=>setCurrency(e.target.value as NegotiationCurrency)} className="mt-2 block min-h-12 rounded border border-neutral-300 px-3 text-base"><option>USD</option><option>EUR</option></select>
        </label>
      </div>
      {currency==="EUR"&&<p className="text-sm text-neutral-600">EUR offers are reviewed personally. We do not assume exchange rates.</p>}
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" required checked={separate} onChange={e=>setSeparate(e.target.checked)} className="size-5 shrink-0"/>This amount excludes shipping, duties and taxes.</label>
      <button disabled={busy} className="min-h-12 w-full rounded bg-[#344d40] px-4 font-medium text-white disabled:opacity-50">{busy?"Submitting…":"Submit offer"}</button>
    </fieldset>
    {error&&<p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm">{error}</p>}
    <p className="text-xs leading-5 text-neutral-600">An offer is not an order or reservation. Final price, availability, shipping and taxes require personal confirmation.</p>
  </form>;
}
export function RequestPurchase({session}:{session:NegotiationSession}){
  const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState("");
  async function proceed(){
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/negotiation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"proceed",sessionId:session.id,revision:session.revision})});
      const result=await response.json();
      if(!response.ok){setError(result.error||"Unable to proceed.");return;}
      router.refresh();
    }catch{setError("Unable to proceed. Please try again.");}finally{setBusy(false);}
  }
  return <div className="mt-4"><button type="button" disabled={busy} onClick={proceed} className="min-h-12 w-full rounded bg-[#344d40] px-4 font-medium text-white disabled:opacity-50">{busy?"Submitting…":"Request to proceed"}</button>
    {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<p className="mt-2 text-xs leading-5 text-neutral-600">This requests personal order preparation only. No payment is collected and no work is reserved.</p></div>;
}
