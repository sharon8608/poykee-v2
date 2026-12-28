import type {Metadata} from "next";
import Link from "next/link";
import {getLocale} from "@/lib/i18n/server";
import {conversationInventory} from "@/lib/concierge/conversation-store";
import {curate,parseCuration} from "@/lib/concierge/curation";
import {artTypes} from "@/lib/concierge/search";
import ProductGrid from "@/components/ProductGrid";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Build an artwork selection",robots:{index:false,follow:true}};
export default async function SelectionPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const lang=await getLocale(),fr=lang==="fr",t=(en:string,french:string)=>fr?french:en,p=await searchParams;
 const val=(k:string,d="")=>typeof p[k]==="string"?(p[k] as string):d;
 const searched=Boolean(val("total")),input=searched?parseCuration({...p,unit:val("unit",fr?"cm":"in")}):null;
 const inventory=input?await conversationInventory().catch(()=>null):null;
 const result=input&&inventory?curate(inventory.products,input):null;
 const field="mt-2 block min-h-12 w-full rounded border border-neutral-300 bg-white px-3 text-base";
 const displaySize=input?.maxSizeCm?String(Math.round(input.maxSizeCm*(fr?1:1/2.54)*100)/100):val("size");
 const money=(n:number)=>new Intl.NumberFormat(fr?"fr-FR":"en-US",{style:"currency",currency:"USD"}).format(n/100);
 return <main className="mx-auto max-w-7xl px-4 py-9 sm:px-8">
  <Link href="/assistant" className="text-sm underline">← {t("Art concierge","Assistant de recherche")}</Link>
  <h1 className="mt-4 text-4xl tracking-tight sm:text-5xl">{t("Build a curated selection","Composez une sélection personnalisée")}</h1>
  <p className="mt-3 max-w-2xl text-neutral-600">{t("Tell us your subject, quantity and total artwork budget. We will assemble a selection from the current catalogue, without exceeding your budget.","Indiquez le sujet, le nombre d’œuvres et votre budget total. Nous composerons une sélection à partir du catalogue sans dépasser votre budget.")}</p>
  <form action="/assistant/selection" method="get" className="mt-7 grid gap-4 rounded border border-neutral-200 bg-[#faf8f4] p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
   <label className="text-sm font-medium sm:col-span-2">{t("Subject, artist or technique","Sujet, artiste ou technique")}<input name="q" maxLength={240} defaultValue={val("q")} placeholder={t("e.g. French landscapes","Ex. Paysages français")} className={field}/></label>
   <label className="text-sm font-medium">{t("Artwork type","Type d’œuvre")}<select name="type" defaultValue={val("type")} className={field}><option value="">{t("Any","Tous")}</option>{artTypes.map(a=><option key={a.value} value={a.value}>{a.label}</option>)}</select></label>
   <label className="text-sm font-medium">{t("Number of works (1–12)","Nombre d’œuvres (1–12)")}<input name="quantity" type="number" min="1" max="12" required defaultValue={val("quantity","6")} className={field}/></label>
   <label className="text-sm font-medium">{t("Total budget (USD)","Budget total (USD)")}<input name="total" type="number" min=".01" step=".01" required defaultValue={val("total")} className={field}/></label>
   <label className="text-sm font-medium">{t("Max per artwork (USD, optional)","Max. par œuvre (USD, facultatif)")}<input name="per" type="number" min=".01" step=".01" defaultValue={val("per")} className={field}/></label>
   <label className="text-sm font-medium">{t("Maximum longest side (in), optional","Côté le plus long max. (cm), facultatif")}<input name="size" type="number" min=".01" step=".01" defaultValue={displaySize} className={field}/></label>
   <input type="hidden" name="unit" value={fr?"cm":"in"}/>
   <button type="submit" className="btn gallery-action min-h-12 self-end sm:col-span-1">{t("Find my selection","Créer ma sélection")}</button>
  </form>
  {searched&&!input&&<p role="alert" className="mt-5 text-sm text-red-800">{t("Check the number of works, budget and search criteria.","Vérifiez le nombre d’œuvres, le budget et les critères.")}</p>}
  {input&&!inventory&&<p role="status" className="mt-5">{t("The catalogue is temporarily unavailable.","Catalogue temporairement indisponible.")}</p>}
  {result&&<section className="mt-8">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4"><div><h2 className="text-2xl">{result.works.length} / {result.requested} {t("works selected","œuvres sélectionnées")}</h2><p className="mt-1 text-sm text-neutral-600">{result.count} {t("matching works in the catalogue","œuvres correspondantes au catalogue")}</p></div><div><p className="text-xs text-neutral-600">{t("Listed artwork subtotal","Sous-total catalogue")}</p><p className="text-2xl font-medium">{money(result.totalCents)}</p></div></div>
    {result.works.length>0?<><div className="mt-4 flex flex-wrap gap-3"><Link href={"/trade?"+new URLSearchParams(result.works.map(w=>["item",w.id])).toString()} className="btn btn-primary">{t("Request a quote for this selection","Demander un devis pour cette sélection")}</Link><span className="text-sm self-center text-neutral-600">{t("Before shipping; availability and final price to confirm.","Hors livraison ; disponibilité et prix final à confirmer.")}</span></div><div className="mt-6"><ProductGrid products={result.works}/></div></>:<p className="mt-5 text-neutral-600">{t("No matching works within the specified limits.","Aucune œuvre correspondant à vos critères dans ce budget.")}</p>}
  </section>}
 </main>;
}
