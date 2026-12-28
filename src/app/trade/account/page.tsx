import type { Metadata } from "next";
import Link from "next/link";
import {getLocale} from "@/lib/i18n/server";
import { requireTrade, tradeWritesEnabled } from "@/lib/auth/server";
import { listMyRequests } from "@/lib/concierge/request-store";
import { REQUEST_STATUSES } from "@/lib/concierge/request-model";
import { TradeSelectionLink } from "@/components/TradeSelection";
import {negotiationEnabled} from "@/lib/concierge/negotiation-flags";
import TradeSignOut from "@/components/TradeSignOut";
export const metadata: Metadata = { title: "My trade requests", robots: { index:false, follow:false } };
export const dynamic = "force-dynamic";
export default async function TradeAccount() {
  const actor = await requireTrade(),fr=(await getLocale())==="fr";
  const requests = await listMyRequests();
  return <main className="min-h-screen bg-[#fafafa] text-neutral-950">
    <section className="border-b border-[#d6d6d6] bg-[#f3f3f3]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-4 px-4 py-8 sm:px-6 md:py-12">
        <div className="min-w-0"><p className="text-xs uppercase tracking-[0.2em] text-[#454545]">Poykee · Trade account</p>
          <h1 className="mt-3 text-3xl font-light sm:text-5xl">My trade enquiries</h1>
          <p className="mt-3 break-words text-sm text-neutral-600">{actor.email}</p>
        </div>
        <TradeSignOut />
      </div>
    </section>
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap gap-3">
        <TradeSelectionLink label="Create or review selection" className="inline-flex min-h-12 items-center rounded bg-[#171717] px-5 text-sm font-medium text-white" />
        {negotiationEnabled()&&<Link href="/negotiation" className="inline-flex min-h-12 items-center rounded border border-[#171717] px-5 text-sm font-medium">My negotiations</Link>}
        <Link href="/trade/account/orders" className="inline-flex min-h-12 items-center rounded border border-[#171717] px-5 text-sm font-medium">{fr?"Mes commandes":"My orders"}</Link>
        <Link href="/assistant/selection" className="inline-flex min-h-12 items-center rounded border border-[#171717] px-5 text-sm font-medium">{fr?"Composer une sélection":"Build a selection"}</Link>
        <Link href="/trade/account/searches" className="inline-flex min-h-12 items-center rounded border border-[#171717] px-5 text-sm font-medium">Saved searches</Link>
        <Link href="/find" className="inline-flex min-h-12 items-center rounded border border-[#171717] px-5 text-sm font-medium">Find artworks</Link>
      </div>
      {!tradeWritesEnabled() && <p className="mt-4 rounded border border-neutral-200 bg-white p-4 text-sm text-neutral-600">Online request saving is not yet enabled. You can still prepare an email enquiry.</p>}
      {requests === null ? <p role="status" className="mt-6 rounded border border-neutral-200 bg-white p-5">Your requests are temporarily unavailable. Please try again.</p> :
        !requests.length ? <div className="mt-6 rounded-lg border border-neutral-200 bg-white p-6"><h2 className="text-xl">No saved enquiries yet</h2><p className="mt-2 text-sm text-neutral-600">Prepare a selection or describe the artworks you want.</p></div> :
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {requests.map(request => <article key={request.id} className="min-w-0 rounded-lg border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-neutral-600">{new Date(request.created_at).toLocaleDateString("en-US",{year:"numeric",month:"short",day:"numeric",timeZone:"UTC"})}</p>
              <span className="rounded-full bg-[#f3f3f3] px-3 py-1 text-xs font-medium">{REQUEST_STATUSES[request.status]}</span>
            </div>
            <h2 className="mt-3 break-words text-xl font-medium">{request.business}</h2>
            <p className="mt-2 text-sm text-neutral-600">Target quantity: {request.quantity}{request.budget_cents !== null ? " · target per work: "+new Intl.NumberFormat("en-US",{style:"currency",currency:request.currency}).format(request.budget_cents/100) : ""}</p>
            {request.interests && <p className="mt-3 break-words whitespace-pre-line text-sm">{request.interests}</p>}
            {request.items.length > 0 && <ul className="mt-4 space-y-2 border-t border-neutral-200 pt-3 text-sm">{request.items.map(item=><li key={item.id} className="break-words">{item.name} · {item.reference}</li>)}</ul>}
            <p className="mt-4 break-all text-xs text-neutral-500">Request {request.id}</p>
          </article>)}
        </div>}
      <p className="mt-6 text-sm leading-6 text-neutral-600">A saved enquiry is not a reservation or order. Pricing, stock and shipping remain subject to personal confirmation.</p>
    </section>
  </main>;
}
