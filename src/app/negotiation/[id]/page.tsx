import type {Metadata} from "next";
import Link from "next/link";
import {redirect,notFound} from "next/navigation";
import {negotiationEnabled,negotiationWritesEnabled} from "@/lib/concierge/negotiation-flags";
import {negotiationActor,myNegotiation} from "@/lib/concierge/negotiation-store";
import {getLiveProducts} from "@/lib/catalog";
import {displayMoney,NEGOTIATION_LABELS} from "@/lib/concierge/negotiation-model";
import NegotiationOfferForm,{RequestPurchase} from "@/components/NegotiationOfferForm";
import {buyerCheckoutForSession} from "@/lib/checkout/store";
import {negotiatedCheckoutEnabled} from "@/lib/checkout/flags";
import NegotiatedCheckout,{DeliveryForm} from "@/components/NegotiatedCheckout";
import NegotiationHistory from "@/components/NegotiationHistory";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Your private offer",robots:{index:false,follow:false}};
export default async function OfferPage({params}:{params:Promise<{id:string}>}){
  if(!negotiationEnabled()||!(await negotiationActor()))redirect("/negotiation");
  const {id}=await params,record=await myNegotiation(id);if(!record)notFound();
  const {session,turns}=record,last=turns.at(-1);
  const checkout=negotiatedCheckoutEnabled()?await buyerCheckoutForSession(id):null;
  const catalog=await getLiveProducts().catch(()=>[]);
  const expiry=session.quote_expires_at?Date.parse(session.quote_expires_at):0;
  const canProceed=session.status==="quote"&&session.quote_cents!==null&&expiry>Date.now()&&negotiationWritesEnabled();
  return <main className="min-h-screen bg-[#fafafa] px-4 py-8 text-neutral-950 sm:px-6"><div className="mx-auto max-w-5xl">
    <Link href="/negotiation" className="inline-flex min-h-11 items-center text-sm underline">← My negotiations</Link>
    <h1 className="mt-3 text-3xl font-light sm:text-4xl">{session.purchase_kind==="catalogue"?"Your purchase request":"Your offer"}</h1><p className="mt-2 text-sm font-medium text-[#454545]">{NEGOTIATION_LABELS[session.status]}</p>
    <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="min-w-0 rounded border border-neutral-200 bg-white p-4 sm:p-6 self-start"><h2 className="text-xl">Selection</h2><ul className="mt-3 space-y-3">{session.item_ids.map(id=>{const work=catalog.find(p=>p.id===id);return <li key={id} className="break-words text-sm">{work?<Link href={"/products/"+encodeURIComponent(work.slug)} className="underline">{work.name}</Link>:"Artwork "+id+" — contact us to confirm"}</li>;})}</ul>
        {session.quote_cents!==null&&(session.status==="quote"||session.status==="proceed")&&<div className="mt-5 border-t pt-4"><p className="text-sm font-medium">Provisional artwork amount</p><p className="mt-2 text-2xl">{displayMoney(session.quote_cents,session.currency)}</p><p className="mt-2 text-xs text-neutral-600">Shipping, duties and taxes are separate. {session.status==="quote"&&(expiry>Date.now()?"Review valid until "+new Date(expiry).toISOString().slice(0,16).replace("T"," ")+" UTC.":"Review expired; please contact us.")}</p>{canProceed&&<RequestPurchase key={session.revision} session={session}/>}</div>}
        {session.status==="proceed"&&!checkout?.order&&<p className="mt-4 text-sm">Your purchase request is recorded. We will confirm the final delivery costs before payment.</p>}
        {session.status==="proceed"&&checkout&&!checkout.order&&<DeliveryForm sessionId={id} delivery={checkout.delivery?.delivery??null}/>}
        {checkout?.order&&<NegotiatedCheckout key={checkout.order.id+':'+checkout.order.status} order={checkout.order} paypalClientId={checkout.paypalClientId} bankAvailable={checkout.bankAvailable}/>}
      </section>
      <section className="min-w-0 space-y-5">{session.purchase_kind!=="catalogue"&&<NegotiationHistory turns={turns} currency={session.currency}/>}
        {session.status==="countered"&&negotiationWritesEnabled()&&last&&<NegotiationOfferForm key={session.revision} ids={session.item_ids} session={session} lastOffer={last.offer_cents} counter={last.counter_cents}/>}
        {session.status==="review"&&<p className="rounded border bg-white p-4 text-sm">Your offer is awaiting personal review. No order has been created.</p>}
        {session.status==="closed"&&<p className="rounded border bg-white p-4 text-sm">This negotiation is closed. Please contact us for further assistance.</p>}
      </section>
    </div>
  </div></main>;
}
