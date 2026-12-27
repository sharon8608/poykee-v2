import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {requireAdmin,tradePortalEnabled,tradeWritesEnabled} from "@/lib/auth/server";
import {verifiedStockEnabled} from "@/lib/concierge/stock-store";
import {getAdminMatchPreview,markReviewedMatch} from "@/lib/concierge/match-store";
import {buildPrivateMatchDraft} from "@/lib/concierge/match-preview";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"New artwork match previews",robots:{index:false,follow:false}};
function windowDays(input:unknown){return input==="7"?7:input==="30"?30:14;}
async function markReviewed(form:FormData){
  "use server";
  await requireAdmin();
  const days=windowDays(form.get("days"));
  const ok=await markReviewedMatch(String(form.get("owner")??""),String(form.get("ref")??""),days);
  redirect("/poykee-admin/trade/matches?days="+days+"&review="+(ok?"saved":"error"));
}
export default async function MatchesPage({searchParams}:{searchParams:Promise<{days?:string;page?:string;review?:string}>}){
  await requireAdmin();
  const params=await searchParams,days=windowDays(params.days),page=Math.max(1,Math.floor(Number(params.page))||1);
  const enabled=tradePortalEnabled()&&verifiedStockEnabled();
  const results=enabled?await getAdminMatchPreview(days,page).catch(()=>null):null;
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-8 text-neutral-950 sm:px-6">
    <div className="mx-auto max-w-7xl">
      <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← Trade administration</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-3xl font-light sm:text-4xl">New artwork matches</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-neutral-600">Internal preview of newly verified or newly linked works that match approved merchants’ saved preferences. No notification or email is sent, and saved preferences do not constitute mailing consent.</p></div><Link href="/poykee-admin/trade/stock" className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-4 text-sm font-medium">Verified stock</Link></div>
      {!enabled?<p className="mt-6 rounded border border-neutral-200 bg-white p-5">Matching is disabled until the trade portal and the verified stock register are both enabled.</p>:<>
        <form method="get" className="mt-6 flex flex-wrap items-end gap-3"><label className="text-sm font-medium">New stock window<select name="days" defaultValue={String(days)} className="mt-2 block min-h-12 rounded border border-neutral-300 bg-white px-3"><option value="7">Last 7 days</option><option value="14">Last 14 days</option><option value="30">Last 30 days</option></select></label><button className="min-h-12 rounded bg-[#344d40] px-5 text-sm text-white">Preview matches</button></form>
        {params.review&&<p role="status" className="mt-4 rounded border bg-white p-4 text-sm">{params.review==="saved"?"Marked considered. No message was sent.":"Unable to mark the match. Please recheck stock and permission."}</p>}
        {results===null?<p role="alert" className="mt-5 rounded border bg-white p-5">Matching unavailable. Verify the inventory and preferences database.</p>:<>
          <p className="mt-5 text-sm text-neutral-600">{results.eligibleWorks} eligible catalog works · {results.candidateGroups} candidate buyer group(s) before approval checks. {results.hidden?results.hidden+" group(s) on this page excluded because approval could not be verified.":""}</p>
          {!results.groups.length?<p className="mt-4 rounded border bg-white p-5">No unreviewed matches for approved buyers on this page.</p>:<div className="mt-5 space-y-4">{results.groups.map(group=>{
            const shown=group.works.slice(0,8),draft=buildPrivateMatchDraft(shown);
            return <article key={group.ownerId} className="min-w-0 rounded-lg border border-neutral-200 bg-white p-4 sm:p-6">
              <div className="flex flex-wrap justify-between gap-2"><h2 className="break-all text-xl font-medium">{group.email}</h2><span className="rounded bg-[#e6ebe4] px-3 py-1 text-sm">{group.total} match(es)</span></div>
              <p className="mt-2 text-xs text-neutral-600">Approved account. Mailing consent has not been verified.</p>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="min-w-0 space-y-3">{shown.map(work=><div key={work.stockRef} className="rounded border border-neutral-200 p-3"><Link href={"/products/"+encodeURIComponent(work.slug)} className="block break-words text-sm font-medium underline">{work.name}</Link><p className="mt-2 break-words text-xs text-neutral-600">{work.searchLabels.join(" · ")}</p><form action={markReviewed} className="mt-1"><input type="hidden" name="owner" value={group.ownerId}/><input type="hidden" name="ref" value={work.stockRef}/><input type="hidden" name="days" value={days}/><button disabled={!tradeWritesEnabled()} className="min-h-11 text-sm underline disabled:opacity-50">Mark considered (internal only)</button></form></div>)}{group.total>shown.length&&<p className="text-sm text-neutral-600">{group.total-shown.length} more match(es) remain; review the first selection to see the rest.</p>}</div>
                <div className="min-w-0"><h3 className="text-sm font-medium">Private draft — not sent</h3><p className="mt-2 break-words text-sm">Subject: {draft.subject}</p><textarea aria-label="Private message draft" readOnly value={draft.body} rows={12} className="mt-2 w-full rounded border border-neutral-300 p-3 text-sm"/><p className="mt-2 text-xs leading-5 text-neutral-600">Review stock, trade terms and contact permission before any future use. No minimum prices or stock locations included.</p></div>
              </div>
            </article>;
          })}</div>}
          {results.pages>1&&<nav className="mt-6 flex items-center justify-center gap-4 text-sm" aria-label="Match pages">{results.current>1&&<Link href={"/poykee-admin/trade/matches?days="+days+"&page="+(results.current-1)} className="min-h-11 inline-flex items-center underline">Previous</Link>}<span>Page {results.current} of {results.pages}</span>{results.current<results.pages&&<Link href={"/poykee-admin/trade/matches?days="+days+"&page="+(results.current+1)} className="min-h-11 inline-flex items-center underline">Next</Link>}</nav>}
        </>}
      </>}
    </div>
  </main>;
}
