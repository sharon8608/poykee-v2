import type {Metadata} from "next";
import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {requireAdmin} from "@/lib/auth/server";
import {negotiationEnabled,negotiationWritesEnabled} from "@/lib/concierge/negotiation-flags";
import {adminNegotiation,reviewNegotiation} from "@/lib/concierge/negotiation-store";
import {validRequestId,moneyToCents} from "@/lib/concierge/request-model";
import {displayMoney,NEGOTIATION_LABELS} from "@/lib/concierge/negotiation-model";
import {getLiveProducts} from "@/lib/catalog";
import {negotiatedCheckoutEnabled} from "@/lib/checkout/flags";
import {adminCheckoutForSession,issueOrder,confirmBankTransfer,cancelUnpaidOrder,reconcilePayPalOrder} from "@/lib/checkout/store";
import {centsFromText,ORDER_LABELS} from "@/lib/checkout/model";
import {paymentReference} from "@/lib/checkout/paypal-model";
import NegotiationHistory from "@/components/NegotiationHistory";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Review negotiation",robots:{index:false,follow:false}};
async function decide(form:FormData){
  "use server";
  await requireAdmin();
  const id=form.get("id");if(!validRequestId(id))notFound();
  const revision=Number(form.get("revision")),action=form.get("action"),amount=form.get("amount");
  const cents=typeof amount==="string"?moneyToCents(amount):null;
  const result=(action==="close"||(action==="quote"&&form.get("separate")==="on"&&form.get("confirm")==="on"))
    ?await reviewNegotiation({id,revision,action,amount:cents}):{code:"invalid"};
  redirect("/poykee-admin/trade/negotiations/"+id+"?result="+encodeURIComponent(result.code));
}

async function checkoutDecision(form:FormData){
  "use server";
  await requireAdmin();
  const session=form.get("session");
  if(!validRequestId(session))notFound();
  const kind=form.get("kind");
  let result:{code:string}={code:"invalid"};
  if(kind==="issue"&&form.get("confirm") === "on"&&form.get("charges") === "on"){
    const shipping=centsFromText(form.get("shipping")),tax=centsFromText(form.get("tax"));
    if(shipping!==null&&tax!==null)result=await issueOrder(session,Number(form.get("revision")),Number(form.get("delivery_revision")),shipping,tax);
  }else{
    const current=await adminCheckoutForSession(session),id=form.get("order");
    if(validRequestId(id)&&current?.order?.id===id){
      if(kind==="bank_confirm"&&form.get("confirmed")==="on"){
        const received=centsFromText(form.get("received")),currency=form.get("currency"),reference=form.get("reference");
        if(received!==null&&(currency==="USD"||currency==="EUR")&&typeof reference==="string")result=await confirmBankTransfer(id,received,currency,reference);
      }else if(kind==="cancel"&&form.get("confirm")==="on")result=await cancelUnpaidOrder(id);
      else if(kind==="cancel_bank"&&form.get("confirm")==="on")result=await cancelUnpaidOrder(id,true);
      else if(kind==="paypal_reconcile")result=await reconcilePayPalOrder(id);
    }
  }
  redirect("/poykee-admin/trade/negotiations/"+session+"?checkout="+encodeURIComponent(result.code));
}

export default async function AdminOfferPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{result?:string;checkout?:string}>}){
  await requireAdmin();if(!negotiationEnabled())redirect("/poykee-admin/trade/negotiations");
  const {id}=await params,record=await adminNegotiation(id);if(!record)notFound();
  const {session,turns,email}=record,last=turns.at(-1),query=await searchParams,result=query.result;
  const checkout=negotiatedCheckoutEnabled()?await adminCheckoutForSession(id):null;
  const order=checkout?.order,delivery=checkout?.delivery;
  const products=await getLiveProducts().catch(()=>[]);
  const disabled=!negotiationWritesEnabled()||session.status==="closed";
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-8 text-neutral-950 sm:px-6"><div className="mx-auto max-w-6xl">
    <Link href="/poykee-admin/trade/negotiations" className="inline-flex min-h-11 items-center text-sm underline">← Negotiations</Link>
    <h1 className="mt-3 text-3xl font-light sm:text-4xl">{session.purchase_kind==="catalogue"?"Review catalogue purchase":"Review negotiation"}</h1><p className="mt-2 break-words text-sm text-neutral-600">{email??"Buyer account unavailable"} · {session.profile} · {session.purchase_kind==="catalogue"?"Catalogue purchase · ":""}{NEGOTIATION_LABELS[session.status]}</p>
    {result&&<p role="status" className="mt-4 rounded border bg-white p-4 text-sm">{result==="ok"?"Decision recorded in this account. No email or order was created.":result==="private_check_failed"?"Quote blocked: confirm current stock, matching currency and every private minimum. No quote was published.":"Decision not saved. Refresh and check permissions, terms and current status."}</p>}
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <section className="min-w-0 space-y-4">
        <div className="rounded border border-neutral-200 bg-white p-4 sm:p-6"><h2 className="text-xl">Selection</h2><ul className="mt-4 divide-y divide-neutral-200">{session.item_ids.map(id=>{const item=products.find(p=>p.id===id);return <li key={id} className="py-3 text-sm"><p className="break-words">{item?.name??"Artwork "+id}</p><Link href={"/poykee-admin/trade/pricing?id="+encodeURIComponent(id)} className="inline-flex min-h-11 items-center underline">Review private minimum</Link></li>;})}</ul></div>
        <NegotiationHistory turns={turns} currency={session.currency}/>
      </section>
      <section className="min-w-0 self-start rounded border border-[#c6d2c7] bg-white p-4 sm:p-6"><h2 className="text-xl font-medium">Personal quote</h2>
        <p className="mt-2 text-sm leading-6 text-neutral-600">A quote is visible only to this buyer. It expires after 24 hours. Current stock and all private minima are checked transactionally; no sale or reservation is created.</p>
        {session.quote_cents!==null&&<p className="mt-3 text-sm">Last quoted amount: {displayMoney(session.quote_cents,session.currency)}</p>}
        {session.status!=="proceed"&&session.status!=="closed"&&<form action={decide} className="mt-5 space-y-4">
          <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={session.revision}/><input type="hidden" name="action" value="quote"/>
          <label className="block text-sm font-medium">Final artwork-only lot amount ({session.currency})<input name="amount" type="number" required min="0.01" max="1000000" step="0.01" defaultValue={session.quote_cents!==null?(session.quote_cents/100).toFixed(2):last?(last.offer_cents/100).toFixed(2):""} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/></label>
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" required name="separate" className="size-5 shrink-0"/>Shipping, duties and taxes are excluded.</label>
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" required name="confirm" className="size-5 shrink-0"/>I approve displaying this provisional quote to the buyer.</label>
          <button disabled={disabled} className="min-h-12 w-full rounded bg-[#344d40] px-4 font-medium text-white disabled:opacity-50">Approve personal quote</button>
        </form>}
        {session.status==="proceed"&&!order&&<p className="mt-4 rounded border bg-[#e6ebe4] p-3 text-sm">The buyer wants to proceed. The artwork amount is fixed. Confirm delivery and charges before creating a payable order.</p>}
        {query.checkout&&<p role="status" className="mt-4 rounded border bg-[#e6ebe4] p-3 text-sm">{query.checkout==="ok"?"Order decision recorded.":query.checkout==="stock_conflict"?"Order blocked: physical stock, price, private minimum or availability changed.":query.checkout==="amount_mismatch"?"The received amount or currency does not exactly match the order. Do not mark paid.":query.checkout==="reconcile"?"Payment not confirmed yet. Keep the reservation and investigate before charging again.":"Order decision not saved. Check current status and configuration."}</p>}
        {session.status==="proceed"&&negotiatedCheckoutEnabled()&&!checkout&&<p className="mt-4 text-sm text-red-700">Checkout unavailable. Check the staging schema.</p>}
        {session.status==="proceed"&&checkout&&!order&&<section className="mt-5 border-t border-neutral-200 pt-5"><h3 className="font-medium">Create the payment order</h3>
          {delivery?<><p className="mt-2 break-words text-sm text-neutral-600">{delivery.delivery.name}, {delivery.delivery.line1} {delivery.delivery.line2}, {delivery.delivery.city} {delivery.delivery.region} {delivery.delivery.postal}, {delivery.delivery.country}</p>
          <form action={checkoutDecision} className="mt-4 space-y-3">
            <input type="hidden" name="session" value={id}/><input type="hidden" name="kind" value="issue"/><input type="hidden" name="revision" value={session.revision}/><input type="hidden" name="delivery_revision" value={delivery.revision}/>
            <p className="text-sm">Agreed artwork amount: <strong>{session.quote_cents!==null?displayMoney(session.quote_cents,session.currency):"Unavailable"}</strong></p>
            <label className="block text-sm font-medium">Shipping ({session.currency})<input type="number" name="shipping" required min="0" max="1000000" step="0.01" placeholder="Enter 0 if included" className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/></label>
            <label className="block text-sm font-medium">Taxes / duties collected by Poykee ({session.currency})<input type="number" name="tax" required min="0" max="1000000" step="0.01" placeholder="Enter confirmed amount, or 0" className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/></label>
            <label className="flex min-h-11 gap-3 items-center text-sm"><input name="charges" type="checkbox" required className="size-5 shrink-0"/>I confirmed the shipping address, charges and any separately payable import costs.</label>
            <label className="flex min-h-11 gap-3 items-center text-sm"><input name="confirm" type="checkbox" required className="size-5 shrink-0"/>I verified all physical works and secured them against sales on other channels. The website stock will be reserved.</label>
            <button className="min-h-12 w-full rounded bg-[#344d40] px-4 font-medium text-white">Issue fixed-price payment order</button>
          </form></>:<p className="mt-2 text-sm text-neutral-600">Waiting for the buyer’s shipping address.</p>}
        </section>}
        {order&&<section className="mt-5 space-y-3 border-t border-neutral-200 pt-5"><h3 className="font-medium">Payment order</h3><p className="text-xs break-all text-neutral-600">{paymentReference(order.id)}</p><p className="text-sm font-medium text-[#496254]">{ORDER_LABELS[order.status]}</p>
          <dl className="space-y-2 rounded bg-neutral-50 p-3 text-sm">{[["Artwork",order.artwork_cents],["Shipping",order.shipping_cents],["Taxes / duties",order.tax_cents],["Total",order.total_cents]].map(([label,cents])=><div key={String(label)} className="flex justify-between gap-2"><dt>{label}</dt><dd className="shrink-0 font-medium">{displayMoney(Number(cents),order.currency)}</dd></div>)}</dl>
          <p className="break-words text-sm text-neutral-600">{order.delivery.name}, {order.delivery.line1} {order.delivery.line2}, {order.delivery.city} {order.delivery.region} {order.delivery.postal}, {order.delivery.country}</p>
          {order.payment_reference&&<p className="break-all text-xs text-neutral-600">Cleared payment reference: {order.payment_reference}</p>}
          {(order.status==="awaiting_transfer"||(order.status==="cancelled"&&order.method==="bank_transfer"))&&order.profile==="trade"&&<form action={checkoutDecision} className="space-y-3 rounded border p-3">
            <h4 className="font-medium">Confirm cleared bank funds</h4><input type="hidden" name="session" value={id}/><input type="hidden" name="kind" value="bank_confirm"/><input type="hidden" name="order" value={order.id}/>
            <label className="block text-sm font-medium">Actual amount received<input name="received" required type="number" min=".01" step=".01" max="1000000" className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/></label>
            <label className="block text-sm font-medium">Received currency<select name="currency" defaultValue={order.currency} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"><option>USD</option><option>EUR</option></select></label>
            <label className="block text-sm font-medium">Bank transaction / confirmation reference<input name="reference" required maxLength={120} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base"/></label>
            <label className="flex gap-3 min-h-11 items-center text-sm"><input type="checkbox" name="confirmed" required className="size-5 shrink-0"/>I checked my bank account, matched the order reference and confirm cleared funds, not a transfer receipt or promise.</label>
            <button className="min-h-12 w-full rounded bg-[#344d40] px-4 font-medium text-white">Record received payment</button>
          </form>}
          {order.method==="paypal"&&!["paid","paid_review","cancelled"].includes(order.status)&&<form action={checkoutDecision} className="space-y-2"><input type="hidden" name="session" value={id}/><input type="hidden" name="kind" value="paypal_reconcile"/><input type="hidden" name="order" value={order.id}/><button className="min-h-11 w-full rounded border border-[#344d40] px-4 text-sm font-medium">Verify existing PayPal payment</button><p className="text-xs text-neutral-600">Read-only provider verification; does not capture or charge.</p></form>}
          {order.status==="awaiting_method"&&<form action={checkoutDecision} className="space-y-2"><input type="hidden" name="session" value={id}/><input type="hidden" name="kind" value="cancel"/><input type="hidden" name="order" value={order.id}/><label className="flex gap-3 items-center text-sm"><input type="checkbox" name="confirm" required className="size-5 shrink-0"/>Confirm no payment was selected and release local reservation.</label><button className="min-h-11 w-full rounded border border-neutral-300 px-4 text-sm font-medium">Cancel unpaid order</button></form>}
          {order.status==="awaiting_transfer"&&<form action={checkoutDecision} className="space-y-2 border-t border-neutral-200 pt-3"><input type="hidden" name="session" value={id}/><input type="hidden" name="kind" value="cancel_bank"/><input type="hidden" name="order" value={order.id}/><label className="flex gap-3 items-center text-sm"><input type="checkbox" name="confirm" required className="size-5 shrink-0"/>Buyer confirmed no transfer in progress and I checked the bank. Release this reservation only if safe.</label><button className="min-h-11 w-full rounded border border-neutral-300 px-4 text-sm font-medium">Cancel unpaid bank order</button><p className="text-xs text-neutral-600">Any late received funds must be recorded for personal review or refund.</p></form>}
          {order.status==="paid_review"&&<p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">Funds received, but stock needs personal reconciliation. Do not ship or charge again.</p>}
        </section>}
        {session.status!=="closed"&&!order&&<form action={decide} className="mt-6 border-t pt-4"><input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={session.revision}/><input type="hidden" name="action" value="close"/><button disabled={disabled} className="min-h-11 w-full rounded border border-neutral-300 px-4 text-sm font-medium disabled:opacity-50">Close negotiation</button></form>}
      </section>
    </div>
  </div></main>;
}
