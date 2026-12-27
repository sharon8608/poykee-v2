"use client";
import {useState,type FormEvent} from "react";
type Preview={counts:Record<string,number>;issues:{row:number;reason:string}[];issueCount:number;dryRun:boolean};
const labels:Record<string,string>={records:"Rows read",eligible:"Eligible catalog works",offline:"Verified but not published / linked",unavailable:"Sold, reserved or unverified",stale:"Verification too old",invalid:"Invalid rows",conflict:"Conflicting identities",notPublished:"Not in current public catalog"};
export default function InventoryPreview(){
  const [result,setResult]=useState<Preview|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");setResult(null);
    try{
      const response=await fetch("/api/admin/stock-preview",{method:"POST",body:new FormData(event.currentTarget)});
      const data=await response.json();
      if(!response.ok){setError(data.error||"Preview failed.");return;}
      setResult(data);
    }catch{setError("Preview unavailable. Please retry.");}finally{setBusy(false);}
  }
  return <div className="min-w-0 rounded-lg border border-neutral-200 bg-white p-4 sm:p-6">
    <h2 className="text-xl font-medium">Preview an inventory export</h2>
    <p className="mt-2 text-sm leading-6 text-neutral-600">Choose a standardised CSV exported from the physical inventory. This validates records only: it never imports, publishes, changes or deletes any artwork.</p>
    <form onSubmit={submit} className="mt-4 space-y-4">
      <label className="block text-sm font-medium">Verified stock CSV
        <input name="file" type="file" accept=".csv,text/csv" required className="mt-2 block min-h-12 w-full min-w-0 rounded border border-neutral-300 p-2 text-sm"/>
      </label>
      <button disabled={busy} className="min-h-12 w-full rounded bg-[#171717] px-5 font-medium text-white disabled:opacity-60">{busy?"Validating…":"Run read-only preview"}</button>
    </form>
    {error&&<p role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm">{error}</p>}
    {result&&<section aria-live="polite" className="mt-5 border-t border-neutral-200 pt-4">
      <h3 className="font-medium">Validation results — nothing saved</h3>
      <dl className="mt-3 grid grid-cols-2 gap-2">{Object.entries(result.counts).map(([key,value])=><div key={key} className="min-w-0 rounded bg-[#f5f5f5] p-3"><dd className="text-2xl font-medium">{value}</dd><dt className="mt-1 text-xs break-words text-neutral-600">{labels[key]||key}</dt></div>)}</dl>
      {result.issueCount>0&&<div className="mt-4"><p className="text-sm font-medium">{result.issueCount} issue(s) · first {result.issues.length} shown</p><ul className="mt-2 space-y-2 text-sm">{result.issues.map(issue=><li key={issue.row} className="rounded border border-neutral-200 p-3">Row {issue.row}: {issue.reason}</li>)}</ul></div>}
    </section>}
  </div>;
}
