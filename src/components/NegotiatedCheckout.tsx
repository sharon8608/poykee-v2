"use client";
import {useEffect,useState,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {PayPalButtons,PayPalScriptProvider} from "@paypal/react-paypal-js";
import {ORDER_LABELS,parseBank,type BankInstructions,type Order,type DeliveryAddress} from "@/lib/checkout/model";
import {displayMoney} from "@/lib/concierge/negotiation-model";
import {paymentReference} from "@/lib/checkout/paypal-model";
const field="mt-2 min-h-12 w-full min-w-0 rounded border border-neutral-300 px-3 text-base";
async function post(data:object){
  const response=await fetch("/api/negotiated-checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  const result=await response.json();
  if(!response.ok||!result.success)throw new Error(typeof result.error==="string"?result.error:"Checkout unavailable.");
  return result;
}
export function DeliveryForm({sessionId,delivery}:{sessionId:string;delivery:DeliveryAddress|null}){
  const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const data=new FormData(e.currentTarget);setBusy(true);setError("");
    try{
      const d=Object.fromEntries(["name","line1","line2","city","region","postal","country"].map(k=>[k,String(data.get(k)??"").trim()]));
      d.country=d.country.toUpperCase();
      await post({action:"delivery",sessionId,delivery:d});router.refresh();
    }catch(e){setError(e instanceof Error?e.message:"Unable to save address.");}finally{setBusy(false);}
  }
  return <form onSubmit={submit} className="mt-5 space-y-3 border-t border-neutral-200 pt-5">
    <h3 className="font-medium">Delivery details</h3><p className="text-sm text-neutral-600">Save your shipping address so we can confirm the final total before payment.</p>
    <fieldset disabled={busy} className="space-y-3">
      <label className="block text-sm font-medium">Recipient<input name="name" autoComplete="name" required maxLength={100} defaultValue={delivery?.name??""} className={field}/></label>
      <label className="block text-sm font-medium">Street address<input name="line1" autoComplete="address-line1" required maxLength={150} defaultValue={delivery?.line1??""} className={field}/></label>
      <label className="block text-sm font-medium">Apartment / suite (optional)<input name="line2" autoComplete="address-line2" maxLength={150} defaultValue={delivery?.line2??""} className={field}/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-medium">City<input name="city" autoComplete="address-level2" required maxLength={100} defaultValue={delivery?.city??""} className={field}/></label>
        <label className="min-w-0 text-sm font-medium">State / region<input name="region" autoComplete="address-level1" maxLength={100} defaultValue={delivery?.region??""} className={field}/></label>
        <label className="min-w-0 text-sm font-medium">Postal code<input name="postal" autoComplete="postal-code" maxLength={30} defaultValue={delivery?.postal??""} className={field}/></label>
        <label className="min-w-0 text-sm font-medium">Country code<input name="country" autoComplete="country" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" placeholder="US, FR, IL…" defaultValue={delivery?.country??""} className={field+" uppercase"}/></label>
      </div>
      <button className="min-h-12 w-full rounded bg-[#171717] px-4 text-white disabled:opacity-50" disabled={busy}>{busy?"Saving…":"Save delivery details"}</button>
    </fieldset>
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {delivery&&<p className="text-xs text-neutral-600">Address saved. We will confirm delivery charges and taxes before making payment available.</p>}
  </form>;
}
export default function NegotiatedCheckout({order,paypalClientId,bankAvailable}:{order:Order;paypalClientId:string|null;bankAvailable:boolean}){
  const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [instructions,setInstructions]=useState<BankInstructions|null>(null);
  const expired=Date.parse(order.expires_at)<=Date.now();
  useEffect(()=>{
    if(!instructions)return;
    const remaining=Date.parse(order.expires_at)-Date.now();
    const timeout=setTimeout(()=>setInstructions(null),Math.max(0,Math.min(remaining,2147483647)));
    const hide=()=>setInstructions(null);
    window.addEventListener("pagehide",hide);
    return ()=>{clearTimeout(timeout);window.removeEventListener("pagehide",hide);};
  },[instructions,order.expires_at]);
  async function revealBank(){
    if(busy)return;setBusy(true);setError("");setInstructions(null);
    try{
      const response=await fetch("/api/negotiated-checkout/bank-instructions",{method:"POST",cache:"no-store",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId:order.id})});
      const data=await response.json(),details=parseBank(data.instructions);
      if(!response.ok||!details)throw new Error("Bank instructions unavailable. Please contact Poykee.");
      setInstructions(details);
    }catch{setError("Bank instructions unavailable. Please contact Poykee.");}finally{setBusy(false);}
  }
  const paid=order.status==="paid"||order.status==="paid_review";
  async function choose(method:"paypal"|"bank_transfer"){
    if(busy)return;setBusy(true);setError("");
    try{await post({action:"choose",orderId:order.id,method});router.refresh();}
    catch(e){setError(e instanceof Error?e.message:"Unable to select method.");}finally{setBusy(false);}
  }
  async function verify(){
    if(busy)return;setBusy(true);setError("");
    try{await post({action:"paypal_capture",orderId:order.id});router.refresh();}
    catch(e){setError(e instanceof Error?e.message:"Payment verification is pending.");}finally{setBusy(false);}
  }
  const d=order.delivery;
  return <section className="mt-6 space-y-4 border-t border-neutral-200 pt-5">
    <div><h2 className="text-xl font-medium">Your order</h2><p className="mt-1 break-all text-xs text-neutral-600">{paymentReference(order.id)}</p><p className="mt-2 text-sm font-medium text-[#454545]">{ORDER_LABELS[order.status]}</p></div>
    <ul className="space-y-1 text-sm">{order.item_names.map((name,i)=><li key={i} className="break-words">{name}</li>)}</ul>
    <dl className="space-y-2 rounded border border-neutral-200 bg-[#fafafa] p-3 text-sm">
      {[["Agreed artwork price",order.artwork_cents],["Shipping",order.shipping_cents],["Taxes / duties collected by Poykee",order.tax_cents]].map(([label,value])=><div key={String(label)} className="flex justify-between gap-3"><dt>{label}</dt><dd className="shrink-0 tabular-nums">{displayMoney(Number(value),order.currency)}</dd></div>)}
      <div className="flex justify-between gap-3 border-t border-neutral-300 pt-2 text-lg font-medium"><dt>Total payable</dt><dd className="shrink-0">{displayMoney(order.total_cents,order.currency)}</dd></div>
    </dl>
    <p className="break-words text-sm text-neutral-600">Delivery: {d.name}, {d.line1}{d.line2?", "+d.line2:""}, {d.city} {d.region} {d.postal}, {d.country}.</p>
    <p className="text-xs leading-5 text-neutral-600">This total is fixed for this order. Any import charges not collected by Poykee must be agreed separately before ordering.</p>
    {order.status==="awaiting_method"&&!expired&&<div className="space-y-3">
      <p className="text-sm font-medium">Choose your payment method</p>
      {paypalClientId&&<button type="button" disabled={busy} onClick={()=>choose("paypal")} className="min-h-12 w-full rounded border border-[#171717] bg-white px-4 font-medium">Pay with PayPal</button>}
      {order.profile==="trade"&&bankAvailable&&<button type="button" disabled={busy} onClick={()=>choose("bank_transfer")} className="min-h-12 w-full rounded border border-[#171717] bg-white px-4 font-medium">Bank transfer — trade accounts</button>}
      {!paypalClientId&&!(order.profile==="trade"&&bankAvailable)&&<p className="text-sm text-neutral-600">No payment method is configured. Please contact Poykee.</p>}
      <p className="text-xs text-neutral-600">Choose only one method. Contact us before changing it to avoid sending duplicate payments.</p>
    </div>}
    {order.status==="awaiting_transfer"&&order.profile==="trade"&&order.method==="bank_transfer"&&!expired&&<div className="space-y-3 rounded border border-[#d6d6d6] bg-[#f3f3f3] p-4">
      <h3 className="font-medium">Bank transfer instructions</h3>
      <p className="text-sm">Send exactly {displayMoney(order.total_cents,order.currency)} in {order.currency}, using this reference:</p>
      <p className="break-all font-mono text-sm font-medium">{paymentReference(order.id)}</p>
      {instructions?<dl className="space-y-2 text-sm">{([
        ["beneficiary","Beneficiary"],["beneficiary_address","Beneficiary address"],["bank","Bank name"],["bank_address","Bank address"],["account","Account / IBAN"],["swift","SWIFT / BIC"],["routing","Routing / clearing code"],["network","Transfer network"],["account_type","Account type"]
      ] as const).filter(([key])=>instructions[key]).map(([key,label])=><div key={key}><dt className="text-xs text-neutral-600">{label}</dt><dd className="mt-1 break-words font-medium">{instructions[key]}</dd></div>)}</dl>:<button type="button" onClick={revealBank} disabled={busy} className="min-h-12 w-full rounded bg-[#171717] px-4 font-medium text-white">{busy?"Checking…":"Show secure bank details"}</button>}
      {instructions&&<button type="button" className="text-sm underline" onClick={()=>setInstructions(null)}>Hide bank details</button>}
      <p className="text-sm">Awaiting cleared funds. We will mark the order paid only after receipt of the full amount.</p>
    </div>}
    {expired&&order.status==="awaiting_transfer"&&<p className="text-sm text-neutral-600">Payment instructions expired. If you already sent a transfer, do not pay again; contact Poykee.</p>}
    {order.method==="paypal"&&!paid&&order.status!=="cancelled"&&paypalClientId&&<div className="space-y-3">
      {!expired&&["paypal_pending","paypal_creating","paypal_ready"].includes(order.status)&&<PayPalScriptProvider options={{clientId:paypalClientId,currency:order.currency,intent:"capture"}}>
        <PayPalButtons style={{layout:"vertical",shape:"rect",label:"paypal"}} createOrder={async()=>{setError("");const result=await post({action:"paypal_create",orderId:order.id});if(!result.id)throw new Error("PayPal order unavailable");return result.id;}} onApprove={async()=>{await verify();}} onError={()=>setError("PayPal checkout unavailable. If a payment was approved, do not pay again.")}/>
      </PayPalScriptProvider>}
      {["paypal_ready","paypal_capturing"].includes(order.status)&&<button type="button" disabled={busy} onClick={verify} className="min-h-12 w-full rounded border border-[#171717] px-4 text-sm font-medium">{busy?"Verifying…":"Verify / finish approved PayPal payment"}</button>}
      {order.status==="paypal_capturing"&&<p className="text-sm text-neutral-600">Verification pending. Please do not pay again.</p>}
    </div>}
    {expired&&order.status==="awaiting_method"&&<p className="text-sm text-neutral-600">Payment request expired. Please contact Poykee for confirmation.</p>}
    {paid&&<p role="status" className="rounded border border-[#d6d6d6] bg-[#f3f3f3] p-3 text-sm">{order.status==="paid"?"Payment received. We will contact you about delivery.":"Payment received. We need to check the order personally before delivery."}</p>}
    {error&&<p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  </section>;
}
