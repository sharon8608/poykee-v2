import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {requireAdmin} from "@/lib/auth/server";
import {negotiationEnabled,negotiationWritesEnabled,automaticCountersEnabled,automaticQuotesEnabled} from "@/lib/concierge/negotiation-flags";
import {adminNegotiations,readDealPolicies,saveDealPolicy} from "@/lib/concierge/negotiation-store";
import {parseDiscountSchedule,NEGOTIATION_LABELS,type DealPolicy,type NegotiationProfile} from "@/lib/concierge/negotiation-model";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Negotiation settings",robots:{index:false,follow:false}};
async function savePolicy(form:FormData){
  "use server";
  await requireAdmin();
  const profile=form.get("profile"),single=parseDiscountSchedule(form.get("single")),lot=parseDiscountSchedule(form.get("lot"));
  const ok=(profile==="trade"||profile==="retail")&&single!==null&&lot!==null&&await saveDealPolicy({profile,enabled:form.get("enabled")==="on",auto_quote:form.get("auto_quote")==="on",single_bps:single,lot_bps:lot});
  redirect("/poykee-admin/trade/negotiations?policy="+(ok?"saved":"error"));
}
function PolicyForm({profile,rule,disabled}:{profile:NegotiationProfile;rule?:DealPolicy;disabled:boolean}){
  const title=profile==="trade"?"Professional buyers":"Private buyers";
  return <form action={savePolicy} className="min-w-0 space-y-4 rounded border border-neutral-200 bg-white p-4 sm:p-6">
    <input type="hidden" name="profile" value={profile}/><h2 className="text-xl font-medium">{title}</h2>
    <p className="text-xs text-neutral-600">{rule?"Last edited "+rule.updated_at.slice(0,10):"Not configured — personal review only."}</p>
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input className="size-5 shrink-0" name="enabled" type="checkbox" defaultChecked={rule?.enabled??false}/>Enable this profile’s automatic counter-proposals</label>
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input className="size-5 shrink-0" name="auto_quote" type="checkbox" defaultChecked={rule?.auto_quote??false}/>Also allow a provisional artwork-only quote when an offer meets the approved ladder</label>
    <label className="block text-sm font-medium">Single artwork — successive discounts (%)
      <input className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base" name="single" required placeholder="Enter 1–3 increasing percentages" defaultValue={rule?.single_bps.map(b=>b/100).join(", ")??""}/>
    </label>
    <label className="block text-sm font-medium">Multiple artworks — successive discounts (%)
      <input className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base" name="lot" required placeholder="Enter 1–3 increasing percentages" defaultValue={rule?.lot_bps.map(b=>b/100).join(", ")??""}/>
    </label>
    <p className="text-xs leading-5 text-neutral-600">Separate percentages with commas (e.g. 5, 10, 15 — example only). Discounts apply to the total current public USD price and can never override the private minimums. If provisional quotes are enabled, qualifying offers can receive a 24-hour quote without your intervention; an order always requires personal confirmation.</p>
    <button disabled={disabled} className="min-h-12 w-full rounded bg-[#171717] px-4 font-medium text-white disabled:opacity-50">Save private policy</button>
  </form>;
}
export default async function NegotiationAdminPage({searchParams}:{searchParams:Promise<{policy?:string}>}){
  await requireAdmin();
  const enabled=negotiationEnabled(),writes=negotiationWritesEnabled(),auto=automaticCountersEnabled(),autoQuote=automaticQuotesEnabled();
  const [settings,sessions]=enabled?await Promise.all([readDealPolicies(),adminNegotiations()]):[null,null];
  const message=(await searchParams).policy;
  return <main className="min-h-screen bg-[#fafafa] px-4 py-8 text-neutral-950 sm:px-6"><div className="mx-auto max-w-6xl">
    <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← Trade administration</Link>
    <div className="mt-3 flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-light sm:text-4xl">Negotiations</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Private price rules, buyer offers and final personal quotes. No automatic checkout, reservation, payment or external messages.</p></div><Link href="/poykee-admin/trade/orders" className="inline-flex min-h-11 items-center rounded border border-[#171717] px-4 text-sm font-medium">Payment orders</Link><Link href="/poykee-admin/trade/pricing" className="inline-flex min-h-11 items-center rounded border border-[#171717] px-4 text-sm font-medium">Private minimum prices</Link></div>
    <dl className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{[["Negotiation portal",enabled],["Saving offers",writes],["Automatic counter-proposals",auto],["Automatic provisional quotes",autoQuote]].map(([name,value])=><div key={String(name)} className="rounded border bg-white p-3"><dt className="text-xs text-neutral-600">{name}</dt><dd className="mt-1 font-medium">{value?"Enabled":"Disabled"}</dd></div>)}</dl>
    {message&&<p role="status" className="mt-5 rounded border bg-white p-4 text-sm">{message==="saved"?"Private policy saved. No offer or message was created.":"Unable to save. Check the percentages and feature settings."}</p>}
    {enabled?<>{settings===null?<p role="alert" className="mt-5 rounded border bg-white p-4">Policies unavailable. Check the staging schema.</p>:<div className="mt-5 grid gap-4 md:grid-cols-2">{(["retail","trade"] as const).map(profile=><PolicyForm key={profile} profile={profile} rule={settings.find(p=>p.profile===profile)} disabled={!writes}/>)}</div>}
      <h2 className="mt-8 text-xl font-medium">Offer queue</h2>
      {sessions===null?<p className="mt-3 text-sm">The queue is unavailable.</p>:sessions.length===0?<p className="mt-3 rounded border bg-white p-4 text-sm">No negotiations yet.</p>:<div className="mt-4 grid gap-3 md:grid-cols-2">{sessions.map(session=><Link key={session.id} href={"/poykee-admin/trade/negotiations/"+session.id} className="rounded border border-neutral-200 bg-white p-4 hover:border-[#171717]"><p className="font-medium">{session.item_ids.length} artwork(s) · {session.profile==="trade"?"Trade":"Private"} · {session.currency}</p><p className="mt-2 text-sm text-neutral-600">{session.purchase_kind==="catalogue"?"Catalogue purchase · ":""}{NEGOTIATION_LABELS[session.status]} · {session.updated_at.slice(0,10)}</p><p className="mt-1 break-all text-xs text-neutral-500">{session.id}</p></Link>)}</div>}
    </>:<p className="mt-5 rounded border bg-white p-5 text-sm">Negotiations remain disabled until verified inventory and the isolated database are ready. No rules or transactions have been activated.</p>}
  </div></main>;
}
