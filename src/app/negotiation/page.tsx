import type {Metadata} from "next";
import Link from "next/link";
import {getActor} from "@/lib/auth/server";
import {negotiationEnabled,negotiationWritesEnabled} from "@/lib/concierge/negotiation-flags";
import {negotiationActor,myNegotiations} from "@/lib/concierge/negotiation-store";
import {getConciergeProducts} from "@/lib/concierge/stock-store";
import {selectionIds,selectedCatalogWorks} from "@/lib/concierge/trade";
import {NEGOTIATION_LABELS} from "@/lib/concierge/negotiation-model";
import TradeLoginForm from "@/components/TradeLoginForm";
import TradeSignOut from "@/components/TradeSignOut";
import {catalogueCheckoutEnabled} from "@/lib/checkout/flags";
import {catalogueTotalCents} from "@/lib/checkout/catalogue-model";
import DirectPurchaseForm from "@/components/DirectPurchaseForm";
import NegotiationOfferForm from "@/components/NegotiationOfferForm";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Private offers",robots:{index:false,follow:false}};
export default async function NegotiationPage({searchParams}:{searchParams:Promise<{item?:string|string[];buy?:string}>}){
  const params=await searchParams,ids=selectionIds(typeof params.item==="string"?[params.item]:params.item??[]);
  if(!negotiationEnabled())return <main className="mx-auto max-w-2xl px-4 py-12"><h1 className="text-3xl">Private offers</h1><p className="mt-4">Online offers are not available yet.</p><Link href="/contact" className="mt-5 inline-flex min-h-11 items-center underline">Contact Poykee</Link></main>;
  const actor=await negotiationActor(),signedIn=!actor?await getActor():null;
  const catalog=actor&&ids.length?await getConciergeProducts().catch(()=>null):[];
  const works=catalog?selectedCatalogWorks(catalog,ids):[];
  const sessions=actor?await myNegotiations():[];
  const direct=params.buy==="1",expected=catalogueTotalCents(works.map(w=>w.price));
  return <main className="min-h-screen bg-[#fafafa] px-4 py-8 text-neutral-950 sm:px-6">
    <div className="mx-auto max-w-5xl">
      <Link href="/find" className="inline-flex min-h-11 items-center text-sm underline">← Find artworks</Link>
      <div className="mt-3 flex flex-wrap justify-between gap-4"><div><h1 className="text-3xl font-light sm:text-5xl">{direct?"Buy artwork":"Private offers"}</h1><p className="mt-3 max-w-xl text-sm leading-6 text-neutral-600">{direct?"Request your selected artwork at the listed price. Delivery and stock will be confirmed before payment.":"Request a price for a single artwork or for an entire selection."}</p></div>{(actor||signedIn)&&<TradeSignOut destination="/negotiation"/>}</div>
      {!actor?<section className="mt-6 max-w-md rounded border bg-white p-5"><h2 className="text-xl">{direct?"Sign in to request your purchase":"Sign in to make an offer"}</h2><p className="mt-2 text-sm text-neutral-600">Use your approved buyer or trade account. If you need an account, <Link href="/contact" className="underline">contact us</Link>.</p><TradeLoginForm mode="negotiation" denied={Boolean(signedIn)}/></section>:<>
        <p className="mt-4 break-words text-sm text-neutral-600">{actor.email} · {actor.profile==="trade"?"Trade account":"Private buyer"}</p>
        {ids.length>0&&<div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2">
          <section className="min-w-0 rounded border border-neutral-200 bg-white p-4 sm:p-6"><h2 className="text-xl">Selected artworks</h2>
            {catalog===null||works.length!==ids.length?<p role="alert" className="mt-3 text-sm">Some works cannot currently be confirmed. Please review your selection before making an offer.</p>:<><ul className="mt-4 divide-y divide-neutral-200">{works.map(w=><li key={w.id} className="py-3"><Link href={"/products/"+encodeURIComponent(w.slug)} className="break-words text-sm underline">{w.name}</Link><p className="mt-1 text-sm">{w.price>0?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(w.price):"Price on request"}</p></li>)}</ul><p className="mt-3 text-xs leading-5 text-neutral-600">Availability and any proposed price remain subject to personal confirmation.</p></>}
          </section>
          {catalog!==null&&works.length===ids.length&&negotiationWritesEnabled()?
            direct?catalogueCheckoutEnabled()&&expected!==null?<DirectPurchaseForm ids={ids} expectedCents={expected}/>:<p className="rounded border bg-white p-4 text-sm">A catalogue purchase is not available for this selection right now.</p>:<NegotiationOfferForm ids={ids}/>
            :<p className="rounded border bg-white p-4 text-sm">This selection cannot be submitted right now.</p>}
        </div>}
        <section className="mt-8"><h2 className="text-xl font-medium">My purchases and offers</h2>
          {sessions===null?<p className="mt-3 text-sm">Your negotiations are temporarily unavailable.</p>:sessions.length===0?<p className="mt-3 text-sm text-neutral-600">No offers yet. Choose one or more artworks to begin.</p>:<div className="mt-4 grid gap-3 sm:grid-cols-2">{sessions.map(s=><Link key={s.id} href={"/negotiation/"+s.id} className="block rounded border border-neutral-200 bg-white p-4 hover:border-[#171717]"><p className="font-medium">{s.item_ids.length} artwork{s.item_ids.length!==1?"s":""} · {s.currency}</p><p className="mt-2 text-sm text-neutral-600">{s.purchase_kind==="catalogue"?"Catalogue purchase · ":""}{NEGOTIATION_LABELS[s.status]}</p><p className="mt-1 text-xs text-neutral-500">{s.updated_at.slice(0,10)}</p></Link>)}</div>}
        </section>
      </>}
    </div>
  </main>;
}
