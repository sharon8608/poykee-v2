import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {requireTrade, tradeWritesEnabled} from "@/lib/auth/server";
import {artTypes} from "@/lib/concierge/search";
import {listMySavedSearches,createSavedSearch,deleteMySavedSearch} from "@/lib/concierge/request-store";
import {conversationInventory} from "@/lib/concierge/conversation-store";
import {savedSearchMatches} from "@/lib/concierge/match-alerts";
import SavedMatchAlert from "@/components/SavedMatchAlert";
import {getMyAlertPreference,setMyAlertPreference} from "@/lib/alerts/store";
import {getLocale} from "@/lib/i18n/server";
import {validateSavedSearch,savedSearchHref} from "@/lib/concierge/saved-search";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Saved artwork searches",robots:{index:false,follow:false}};
async function addSearch(data:FormData){
  "use server";
  await requireTrade();
  const input=validateSavedSearch({label:data.get("label"),query:data.get("query"),type:data.get("type"),max:data.get("max")});
  const ok=input?await createSavedSearch(input):false;
  redirect("/trade/account/searches?result="+(ok?"saved":"error"));
}
async function removeSearch(data:FormData){
  "use server";
  await requireTrade();
  const ok=await deleteMySavedSearch(String(data.get("id")??""));
  redirect("/trade/account/searches?result="+(ok?"removed":"error"));
}
async function updateEmailAlert(data:FormData){
  "use server";
  await requireTrade();
  const ok=await setMyAlertPreference(data.get("enabled")==="yes",(await getLocale())==="fr"?"fr":"en");
  redirect("/trade/account/searches?email="+(ok?"saved":"error"));
}
export default async function SavedSearchPage({searchParams}:{searchParams:Promise<{q?:string;type?:string;max?:string;result?:string;email?:string}>}){
  await requireTrade();
  const params=await searchParams;
  const [searches,emailPreference]=await Promise.all([listMySavedSearches(),getMyAlertPreference()]);
  const enabled=tradeWritesEnabled(),fr=(await getLocale())==="fr";
  const inventory=searches?.length?await conversationInventory().catch(()=>null):null;
  const str=(x:unknown,max:number)=>typeof x==="string"?x.slice(0,max):"";
  const field="mt-2 block min-h-12 w-full rounded border border-neutral-300 bg-white px-3 py-2 text-base";
  return <main className="min-h-screen bg-[#fafafa] px-4 py-8 text-neutral-950 sm:px-6">
    <div className="mx-auto max-w-6xl">
      <Link href="/trade/account" className="inline-flex min-h-11 items-center text-sm underline">← My trade account</Link>
      <h1 className="mt-3 text-3xl font-light sm:text-4xl">Saved artwork searches</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">{fr?"Enregistrez vos recherches et choisissez de recevoir un récapitulatif des nouvelles œuvres correspondantes.":"Save sourcing preferences and choose whether to receive new artwork matches by email."}</p>
      <section className="mt-5 rounded border border-neutral-200 bg-white p-4">
        <h2 className="font-medium">{fr?"Alertes e-mail":"Email alerts"}</h2>
        <p className="mt-2 text-sm text-neutral-600">{fr?"Au maximum un récapitulatif par semaine, uniquement si de nouvelles œuvres correspondent à vos recherches et que le stock est vérifié. Désabonnement à tout moment.":"At most one digest per week, only when new artworks match your searches and stock is verified. Unsubscribe at any time."}</p>
        {params.email&&<p role="status" className="mt-2 text-sm">{params.email==="saved"?(fr?"Préférence enregistrée.":"Preference saved."):(fr?"Modification impossible.":"Unable to update preference.")}</p>}
        {emailPreference===null?<p className="mt-2 text-sm">{fr?"Préférences e-mail indisponibles.":"Email preferences unavailable."}</p>:<form action={updateEmailAlert} className="mt-3">
          <input type="hidden" name="enabled" value={emailPreference?"no":"yes"}/>
          <button disabled={!enabled} className="btn btn-secondary">{emailPreference?(fr?"Désactiver les alertes":"Turn off email alerts"):(fr?"Je souhaite recevoir les alertes":"Opt in to email alerts")}</button>
        </form>}
      </section>
      {params.result&&<p role="status" className="mt-4 rounded border bg-white p-4 text-sm">{params.result==="saved"?"Search saved.":params.result==="removed"?"Search removed.":"Unable to save or remove the search. Check your criteria or try again."}</p>}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-xl font-medium">New saved search</h2>
          <form action={addSearch} className="mt-4 space-y-4">
            <label className="block text-sm font-medium">Search name<input name="label" maxLength={80} required className={field} placeholder="e.g. Religious paintings for my shop"/></label>
            <label className="block text-sm font-medium">What are you looking for?<textarea name="query" defaultValue={str(params.q,240)} maxLength={240} rows={3} className={field} placeholder="Describe the subject, style, artist or technique"/></label>
            <label className="block text-sm font-medium">Artwork type<select name="type" defaultValue={str(params.type,30)} className={field}><option value="">Any</option>{artTypes.map(type=><option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
            <label className="block text-sm font-medium">Maximum price (USD, optional)<input name="max" type="number" min="0.01" max="1000000" step="0.01" defaultValue={str(params.max,12)} className={field}/></label>
            <button disabled={!enabled} className="min-h-12 w-full rounded bg-[#171717] px-5 font-medium text-white disabled:opacity-50">Save search</button>
            {!enabled&&<p className="text-sm text-neutral-600">Saving is disabled in this environment.</p>}
          </form>
        </section>
        <section className="min-w-0">
          <h2 className="text-xl font-medium">My preferences</h2>
          {searches===null?<p role="status" className="mt-4 rounded border bg-white p-5">Saved searches are temporarily unavailable.</p>:!searches.length?<p className="mt-4 rounded border bg-white p-5 text-sm text-neutral-600">No saved searches yet.</p>:<div className="mt-4 space-y-3">{searches.map(search=><article key={search.id} className="min-w-0 rounded-lg border border-neutral-200 bg-white p-4"><h3 className="break-words font-medium">{search.label}</h3><p className="mt-2 break-words text-sm text-neutral-600">{[search.query,artTypes.find(type=>type.value===search.art_type)?.label,search.max_usd_cents!==null?"USD "+(search.max_usd_cents/100).toFixed(2)+" maximum":""].filter(Boolean).join(" · ")}</p><div className="mt-3 flex flex-wrap items-center gap-3"><Link href={savedSearchHref(search)} className="inline-flex min-h-11 items-center rounded border border-[#171717] px-4 text-sm">{fr?"Voir les résultats":"Check matches"}</Link><form action={removeSearch}><input type="hidden" name="id" value={search.id}/><button disabled={!enabled} className="min-h-11 px-2 text-sm underline disabled:opacity-50">Remove</button></form></div><SavedMatchAlert searchId={search.id} ids={inventory?savedSearchMatches(inventory.products,search).map(w=>w.id):null} href={savedSearchHref(search)}/></article>)}</div>}
        </section>
      </div>
    </div>
  </main>;
}
