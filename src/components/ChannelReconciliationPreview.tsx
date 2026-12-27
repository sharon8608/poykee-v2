"use client";
import {useState} from "react";
import {reconcileChannels,type ReconciliationReport} from "@/lib/concierge/channel-reconciliation";
const example={registry:[{stock_ref:"FIXTURE-FR-01",product_id:"fixture-001",location:"FR",status:"available",checked_at:"YYYY-MM-DDTHH:mm:ssZ",first_verified_at:"YYYY-MM-DDTHH:mm:ssZ",catalog_linked_at:"YYYY-MM-DDTHH:mm:ssZ",evidence_ref:"verified inventory evidence"}],mappings:[{channel:"poykee",listing_id:"fixture-001",stock_ref:"FIXTURE-FR-01",product_id:"fixture-001"}],observations:[{channel:"poykee",listing_id:"fixture-001",status:"active",observed_at:"YYYY-MM-DDTHH:mm:ssZ",evidence_ref:"export reference"}]};
export default function ChannelReconciliationPreview(){
  const [report,setReport]=useState<ReconciliationReport|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  async function preview(file:File|undefined){
    setReport(null);setError("");if(!file)return;
    if(file.size>12_000_000){setError("File exceeds 12 MB.");return;}
    setBusy(true);
    try{setReport(reconcileChannels(JSON.parse(await file.text()),new Date()));}
    catch(e){setError(e instanceof SyntaxError?"Invalid JSON file.":e instanceof Error?e.message:"Unable to review file.");}
    finally{setBusy(false);}
  }
  function save(){
    if(!report)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="poykee-reconciliation-preview.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="min-w-0 rounded border border-neutral-200 bg-white p-4 sm:p-6">
    <h2 className="text-xl font-medium">Marketplace reconciliation preview</h2>
    <p className="mt-2 text-sm leading-6 text-neutral-600">Compare verified physical IDs with explicit eBay, Etsy and Poykee listing mappings and timestamped status exports. No data is uploaded or saved and no listing is changed. “No conflict found” is not confirmation of stock or complete marketplace coverage.</p>
    <label className="mt-4 block text-sm font-medium">Reconciliation JSON<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>void preview(e.target.files?.[0])} className="mt-2 block min-h-12 w-full text-sm"/></label>
    <details className="mt-2 text-sm"><summary className="cursor-pointer font-medium">Required file format (synthetic example)</summary><pre className="mt-2 max-h-60 overflow-auto rounded bg-neutral-100 p-3 text-xs">{JSON.stringify(example,null,2)}</pre><p className="mt-2 text-xs">Replace placeholder timestamps with actual ISO dates. Include each exact verified listing and a single observation: active, sold, reserved, inactive or unknown.</p></details>
    {error&&<p role="alert" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {report&&<div className="mt-5 space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">{([["block","Block / investigate"],["review","Review"],["clear","No conflict found"]] as const).map(([key,label])=><div key={key} className="rounded border p-3"><p className="text-2xl font-medium">{report.counts[key]}</p><p className="text-xs">{label}</p></div>)}</div>
      {report.issues.length>0&&<p role="alert" className="rounded bg-amber-50 p-3 text-sm">{report.issues.length} unmapped observation(s). Review the exported report before any action.</p>}
      <button type="button" onClick={save} className="min-h-11 rounded border border-neutral-400 px-3 text-sm font-medium">Download complete review</button>
      <ul className="divide-y">{report.rows.slice(0,100).map(row=><li key={row.stock_ref} className="py-3"><p className="break-words font-medium text-sm">{row.stock_ref} · {row.location} · {row.decision==="clear"?"No conflict found":row.decision==="block"?"Block / investigate":"Review"}</p><p className="mt-1 break-words text-xs text-neutral-600">{row.listings.map(l=>l.channel+" "+l.listing_id+" ("+l.status+")").join(" · ")||"No known listings"}</p>{row.reasons.map(reason=><p key={reason} className="mt-1 text-sm">{reason}</p>)}</li>)}</ul>
      {report.rows.length>100&&<p className="text-xs text-neutral-600">First 100 results shown. The downloaded review has every result.</p>}
    </div>}
  </section>;
}
