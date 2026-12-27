import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/server";
import {configuredStockAge,getAdminStockAssessment,verifiedStockEnabled} from "@/lib/concierge/stock-store";
import ChannelReconciliationPreview from "@/components/ChannelReconciliationPreview";
import InventoryPreview from "@/components/InventoryPreview";
import {STOCK_FIELDS} from "@/lib/concierge/verified-stock";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Verified physical stock",robots:{index:false,follow:false}};
export default async function StockPage(){
  await requireAdmin();
  const enabled=verifiedStockEnabled();
  const summary=enabled?await getAdminStockAssessment().catch(()=>null):null;
  const regions=summary?{FR:[...summary.eligible.values()].filter(row=>row.location==="FR").length,IL:[...summary.eligible.values()].filter(row=>row.location==="IL").length}:null;
  let freshness:string;try{freshness=String(configuredStockAge())+" days";}catch{freshness="Invalid configuration";}
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-8 text-neutral-950 sm:px-6">
    <div className="mx-auto max-w-6xl">
      <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← Trade administration</Link>
      <h1 className="mt-3 text-3xl font-light sm:text-4xl">Verified physical stock</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-neutral-600">France and Israel are both supported. Every match must have a unique physical reference, an explicit catalog ID and a recent verification. Offline stock stays private until a catalog listing is created.</p>
      <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2">
        <InventoryPreview/>
        <section className="min-w-0 rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-xl font-medium">Current registry status</h2>
          <p className="mt-2 text-sm">Verified stock gate: <strong>{enabled?"Enabled":"Disabled (default)"}</strong></p>
          <p className="mt-2 text-sm text-neutral-600">Verification freshness window: {freshness}.</p>
          {!enabled?<p className="mt-4 rounded border border-neutral-200 bg-neutral-50 p-4 text-sm">No verified-stock filtering is active. Enable it only after the complete registry has been imported and validated in staging.</p>:summary&&regions?<div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3"><div className="rounded bg-[#e6ebe4] p-4"><p className="text-3xl font-medium">{regions.FR}</p><p className="mt-1 text-sm">France · eligible</p></div><div className="rounded bg-[#e6ebe4] p-4"><p className="text-3xl font-medium">{regions.IL}</p><p className="mt-1 text-sm">Israel · eligible</p></div></div>
            <p className="text-sm">{summary.counts.records} total registry rows; {summary.counts.eligible} eligible catalog works.</p>
            <p className="text-sm text-neutral-600">{summary.counts.offline} verified offline · {summary.counts.stale} stale · {summary.counts.unavailable} unavailable · {summary.counts.conflict+summary.counts.invalid} conflicting/invalid · {summary.counts.notPublished} not currently published.</p>
          </div>:<p role="alert" className="mt-4 rounded bg-red-50 p-4 text-sm">Registry unavailable. Verified search stops rather than falling back to unverified stock.</p>}
          <h3 className="mt-6 font-medium">Required CSV columns</h3>
          <p className="mt-2 break-words rounded bg-neutral-100 p-3 text-xs leading-6">{STOCK_FIELDS.join(", ")}</p>
          <p className="mt-3 text-xs leading-5 text-neutral-600">Use FR or IL, status available/reserved/sold/unverified, and ISO timestamps with a timezone. Do not guess catalog IDs. No upload is saved.</p>
        </section>
      </div>
      <div className="mt-6"><ChannelReconciliationPreview/></div>
    </div>
  </main>;
}
