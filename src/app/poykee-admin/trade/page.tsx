import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin, tradePortalEnabled } from "@/lib/auth/server";
import { listAdminRequests } from "@/lib/concierge/request-store";
import { REQUEST_STATUSES } from "@/lib/concierge/request-model";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Trade enquiries administration", robots:{index:false,follow:false} };
export default async function TradeAdmin() {
  await requireAdmin();
  const enabled = tradePortalEnabled();
  const requests = enabled ? await listAdminRequests() : [];
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-8 text-neutral-950 sm:px-6 md:py-12">
    <section className="mx-auto max-w-6xl">
      <Link href="/poykee-admin" className="inline-flex min-h-11 items-center text-sm underline">← Back to administration</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl font-light sm:text-4xl">Trade enquiries</h1><p className="mt-2 text-sm text-neutral-600">Review requests and prepare internal quotes. No automatic emails or payments.</p></div>
        <div className="flex flex-wrap gap-2">
          <Link href="/poykee-admin/trade/bank" className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-4 text-sm font-medium">Bank settings</Link>
          <Link href="/poykee-admin/trade/orders" className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-4 text-sm font-medium">Payment orders</Link>
          <Link href="/poykee-admin/trade/negotiations" className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-4 text-sm font-medium">Negotiations</Link>
          <Link href="/poykee-admin/trade/stock" className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-4 text-sm font-medium">Verified stock</Link>
          <Link href="/poykee-admin/trade/matches" className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-4 text-sm font-medium">New artwork matches</Link>
          <Link href="/poykee-admin/trade/pricing" className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-4 text-sm font-medium">Private minimum prices</Link>
        </div>
      </div>
      {!enabled ? <div className="mt-6 rounded border border-neutral-200 bg-white p-5">The trade portal is disabled. Enable only after the staging database and roles are verified.</div> :
        requests === null ? <p role="alert" className="mt-6 rounded border border-neutral-200 bg-white p-5">Requests are unavailable. Verify the staging database setup.</p> :
        !requests.length ? <p className="mt-6 rounded-lg border border-neutral-200 bg-white p-5">No requests received yet.</p> :
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {requests.map(request => <article key={request.id} className="min-w-0 rounded-lg border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-neutral-600">{new Date(request.created_at).toISOString().slice(0,10)}</span><span className="rounded-full bg-[#e6ebe4] px-3 py-1 text-xs">{REQUEST_STATUSES[request.status]}</span></div>
            <h2 className="mt-3 break-words text-xl font-medium">{request.business}</h2>
            <p className="mt-2 break-words text-sm text-neutral-600">{request.country} · {request.contact_email}</p>
            <p className="mt-3 text-sm">{request.quantity} requested · {request.items.length} selected{request.budget_cents !== null ? " · target "+new Intl.NumberFormat("en-US",{style:"currency",currency:request.currency}).format(request.budget_cents/100)+" / work" : ""}</p>
            {request.interests && <p className="mt-3 line-clamp-3 break-words text-sm">{request.interests}</p>}
            <Link className="mt-4 inline-flex min-h-11 items-center rounded bg-[#344d40] px-4 text-sm font-medium text-white" href={"/poykee-admin/trade/"+encodeURIComponent(request.id)}>Review enquiry</Link>
          </article>)}
        </div>}
    </section>
  </main>;
}
