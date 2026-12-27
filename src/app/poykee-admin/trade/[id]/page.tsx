import type { Metadata } from "next";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { requireAdmin, tradePortalEnabled, tradeWritesEnabled } from "@/lib/auth/server";
import { getAdminRequest, saveAdminReview, setAdminRequestStatus } from "@/lib/concierge/request-store";
import { verifiedStockEnabled } from "@/lib/concierge/stock-store";
import PrivateOfferCheck from "@/components/PrivateOfferCheck";
import { REQUEST_STATUSES, validRequestId, type RequestStatus } from "@/lib/concierge/request-model";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"Review trade enquiry", robots:{index:false,follow:false} };
async function saveReview(data: FormData) {
  "use server";
  await requireAdmin();
  const id = data.get("id");
  if (!validRequestId(id)) notFound();
  const ok = await saveAdminReview(id,{notes:data.get("notes"),amount:data.get("amount"),currency:data.get("currency")});
  redirect("/poykee-admin/trade/"+id+"?review="+(ok?"saved":"error"));
}
async function updateStatus(data: FormData) {
  "use server";
  await requireAdmin();
  const id = data.get("id");
  const status = data.get("status");
  if (!validRequestId(id) || typeof status !== "string" || !(status in REQUEST_STATUSES)) notFound();
  const ok = await setAdminRequestStatus(id,status as RequestStatus);
  redirect("/poykee-admin/trade/"+id+"?status="+(ok?"saved":"error"));
}
export default async function ReviewPage({params,searchParams}: {params:Promise<{id:string}>;searchParams:Promise<{review?:string;status?:string}>}) {
  await requireAdmin();
  if (!tradePortalEnabled()) redirect("/poykee-admin/trade");
  const {id} = await params;
  if (!validRequestId(id)) notFound();
  const record = await getAdminRequest(id);
  if (!record) return <main className="p-6"><Link href="/poykee-admin/trade" className="underline">Back to requests</Link><p className="mt-4">Request not found or database unavailable.</p></main>;
  const {request,review} = record;
  const messages = await searchParams;
  const disabled = !tradeWritesEnabled();
  return <main className="min-h-screen bg-[#fafafa] px-4 py-8 text-neutral-950 sm:px-6">
    <div className="mx-auto max-w-6xl">
      <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← All trade enquiries</Link>
      <h1 className="mt-3 break-words text-3xl font-light sm:text-4xl">{request.business}</h1>
      <p className="mt-2 break-words text-sm text-neutral-600">{request.contact_email} · {request.country} · {REQUEST_STATUSES[request.status]}</p>
      {(messages.review || messages.status) && <p role="status" className="mt-4 rounded border bg-white p-4 text-sm">{messages.review === "saved" ? "Private draft saved. Nothing was sent." : messages.status === "saved" ? "Request status updated. No email was sent." : "Unable to save. Check permissions, input, and staging database."}</p>}
      <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-xl font-medium">Buyer request</h2>
          <p className="mt-3 text-sm">Quantity: {request.quantity}</p>
          <p className="mt-1 text-sm">Budget per work: {request.budget_cents === null ? "Not specified" : new Intl.NumberFormat("en-US",{style:"currency",currency:request.currency}).format(request.budget_cents/100)}</p>
          {request.website && <p className="mt-2 break-words text-sm">Website/profile: {request.website}</p>}
          {request.interests && <p className="mt-4 whitespace-pre-line break-words text-sm">{request.interests}</p>}
          {request.notes && <p className="mt-4 whitespace-pre-line break-words text-sm">Notes: {request.notes}</p>}
          <h3 className="mt-5 font-medium">Selected artworks ({request.items.length})</h3>
          {request.items.map(item => <div key={item.id} className="mt-3 border-t border-neutral-200 pt-3">
            <Link href={"/products/"+encodeURIComponent(item.slug)} className="break-words text-sm underline">{item.name}</Link>
            <p className="mt-1 break-words text-xs text-neutral-600">Ref: {item.reference} · listed at request: {item.price>0?"USD "+item.price.toFixed(2):"price on request"}</p>
            <Link href={"/poykee-admin/trade/pricing?id="+encodeURIComponent(item.id)} className="mt-2 inline-flex min-h-11 items-center text-sm underline">Review private minimum</Link>
          </div>)}
          <p className="mt-4 text-xs leading-5 text-neutral-600">Snapshot at enquiry time, not verified stock or a reservation.</p>
        </section>
        <section className="min-w-0 rounded-lg border border-[#d6d6d6] bg-white p-5">
          <h2 className="text-xl font-medium">Private quote draft</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-600">Only administration can see this draft. Nothing is published or emailed, and no offer can be accepted here.</p>
          <form action={saveReview} className="mt-4 space-y-4">
            <input type="hidden" name="id" value={id} />
            <label className="block text-sm font-medium">Internal notes
              <textarea name="notes" rows={5} maxLength={2000} defaultValue={review?.internal_notes??""} className="mt-2 w-full rounded border border-neutral-300 p-3 text-base"/>
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
              <label className="min-w-0 text-sm font-medium">Proposed lot amount (optional)
                <input name="amount" type="number" step="0.01" min="0.01" max="1000000" defaultValue={review?.draft_amount_cents != null ? (review.draft_amount_cents/100).toFixed(2) : ""} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base" />
              </label>
              <label className="text-sm font-medium">Currency
                <select name="currency" defaultValue={review?.currency??request.currency} className="mt-2 block min-h-12 rounded border border-neutral-300 px-3 text-base"><option>USD</option><option>EUR</option></select>
              </label>
            </div>
            <button disabled={disabled} className="min-h-12 w-full rounded bg-[#171717] px-4 font-medium text-white disabled:opacity-50">Save private draft</button>
          </form>
          {verifiedStockEnabled()&&request.items.length>0&&<PrivateOfferCheck id={id} amount={review?.draft_amount_cents!=null?(review.draft_amount_cents/100).toFixed(2):""} currency={review?.currency??request.currency}/>}
          <form action={updateStatus} className="mt-6 space-y-3 border-t border-neutral-200 pt-5">
            <input type="hidden" name="id" value={id} />
            <label className="block text-sm font-medium">Buyer-visible request status
              <select name="status" defaultValue={request.status} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base">{Object.entries(REQUEST_STATUSES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
            </label>
            <button disabled={disabled} className="min-h-12 w-full rounded border border-[#171717] px-4 text-sm font-medium disabled:opacity-50">Update status (no email)</button>
          </form>
          {disabled && <p className="mt-4 text-sm text-neutral-600">Writes are disabled in this environment.</p>}
        </section>
      </div>
    </div>
  </main>;
}
