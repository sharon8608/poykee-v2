import { getLocale, getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import CatalogThumbnail from "@/components/CatalogThumbnail";
import {documentedSizeCm,formatSizeCm,localizeDimensions} from "@/lib/dimensions";
import Link from "next/link";
import { getConciergeProducts, verifiedStockEnabled } from "@/lib/concierge/stock-store";
import { artTypes, parseCriteria, refineCriteria, MAX_FOLLOW_UPS, searchArtworks } from "@/lib/concierge/search";

import { tradePortalEnabled } from "@/lib/auth/server";
import { SelectArtwork, TradeSelectionLink } from "@/components/TradeSelection";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Find me an artwork",
  description: "Describe the antique artwork you are looking for and find matches in the Poykee collection.",
  robots: { index: false, follow: true },
};

type Params = { q?: string | string[]; type?: string | string[]; max?: string | string[]; page?: string | string[]; refine?: string | string[] };
const value = (input: string | string[] | undefined) => typeof input === "string" ? input : "";
const PAGE_SIZE = 12;
const examples = ["Religious paintings under $400", "French portraits under $250", "Nude drawings", "Seascapes"];
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export default async function FindPage({ searchParams }: { searchParams: Promise<Params> }) {
  const t=await getT();
  const locale=await getLocale();
  const params = await searchParams;
  const q = value(params.q).slice(0, 240);
  const type = value(params.type).slice(0, 30);
  const max = value(params.max).slice(0, 20);
  const baseCriteria = parseCriteria(q, type, max);
  const followUps = (typeof params.refine === "string" ? [params.refine] : params.refine ?? [])
    .filter(message => typeof message === "string" && message.trim())
    .slice(0, MAX_FOLLOW_UPS).map(message => message.trim().slice(0, 160));
  const criteria = followUps.reduce(refineCriteria, baseCriteria);
  const searched = Boolean(q.trim() || type || max.trim() || followUps.length);
  const hasCriteria = Boolean(criteria.artType || criteria.subjects.length || criteria.terms.length || criteria.maxPrice !== null);
  // Do not load the catalog for invalid or empty searches. Never substitute a stale CSV.
  const catalog = searched && hasCriteria && !criteria.issue ? await getConciergeProducts().catch(() => null) : [];
  const matches = catalog ? searchArtworks(catalog, criteria) : [];
  const pages = Math.ceil(matches.length / PAGE_SIZE);
  const page = Math.max(1, Math.min(pages || 1, Math.floor(Number(value(params.page))) || 1));
  const results = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const typeLabelEn = artTypes.find(item => item.value === criteria.artType)?.label;
  const typeLabel = typeLabelEn ? t(typeLabelEn) : undefined;
  const request = [q, type ? "Type: " + type : "", max ? "Initial maximum USD " + max : "", ...followUps.map(f => "Refinement: " + f)].filter(Boolean).join(" · ");
  const contact = "/contact?" + new URLSearchParams({ request }).toString();
  function pageLink(number: number) {
    const query = new URLSearchParams({ q, type, max, page: String(number) });
    followUps.forEach(message => query.append("refine", message));
    return "/find?" + query.toString();
  }

  return (
    <main className="min-h-screen bg-[#fafafa] text-neutral-950">
      <section className="border-b border-[#dedede] bg-[#f3f3f3]">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 md:py-16">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#454545]">{t("Poykee · Personal art finder")}</p>
          <h1 className="mt-4 text-3xl font-light tracking-tight sm:text-4xl md:text-6xl">{t("Find me an artwork")}</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-neutral-700 md:text-lg">
            {t("Tell us what you are looking for. Explore matching works from our online collection, whether you collect, decorate or buy for your shop.")}
          </p>
          <Link href="/assistant" className="mt-5 inline-flex min-h-12 items-center rounded bg-[#783b46] px-5 py-3 text-sm font-medium text-white">{locale==="fr"?"Discuter avec mon marchand d’art":"Chat with my art concierge"}</Link>
          <form method="get" action="/find" className="mt-6 rounded-lg border border-[#d6d6d6] bg-white p-4 shadow-sm sm:p-5 md:p-7">
            <label htmlFor="finder-query" className="block text-sm font-medium">{t("Describe your search (English or French)")}</label>
            <textarea id="finder-query" name="q" defaultValue={q} maxLength={240} rows={2}
              placeholder={t("e.g. Religious paintings under $400")}
              className="mt-2 min-h-20 w-full resize-y rounded border border-neutral-300 bg-white p-3 text-base focus:border-[#454545] focus:outline-none focus:ring-2 focus:ring-[#d6d6d6]" />
            <div className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
              <div className="min-w-0">
                <label htmlFor="finder-type" className="block text-sm font-medium">{t("Artwork type")}</label>
                <select id="finder-type" name="type" defaultValue={type} className="mt-2 h-12 min-w-0 w-full rounded border border-neutral-300 bg-white px-3 text-base">
                  <option value="">{t("Any / detect from search")}</option>
                  {artTypes.map(item => <option key={item.value} value={item.value}>{t(item.label)}</option>)}
                </select>
              </div>
              <div className="min-w-0">
                <label htmlFor="finder-budget" className="block text-sm font-medium">{t("Maximum price (USD)")}</label>
                <input id="finder-budget" type="number" name="max" min="0.01" step="0.01" defaultValue={max} placeholder={t("Optional")} className="mt-2 h-12 min-w-0 w-full rounded border border-neutral-300 px-3 text-base" />
              </div>
              <button className="h-12 w-full rounded bg-[#171717] sm:col-span-2 lg:col-span-1 px-7 font-medium text-white transition hover:bg-[#000000]" type="submit">{t("Find artworks")}</button>
            </div>
          </form>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-1 text-neutral-600">{t("Try:")}</span>
            {examples.map(example => <Link key={example} href={"/find?" + new URLSearchParams({ q: example }).toString()}
              className="rounded-full border border-[#bcbcbc] bg-white/60 inline-flex min-h-11 items-center px-3 py-2 hover:bg-white">{t(example)}</Link>)}
          </div>
        </div>
      </section>

      {searched && <section className="mx-auto max-w-7xl min-w-0 px-4 py-8 sm:px-6 md:py-10" id="search-results" aria-live="polite">
        {followUps.length > 0 && <div className="mb-6 space-y-2 rounded-lg border border-[#d6d6d6] bg-white p-4">
          <p className="text-sm font-medium text-[#171717]">{t("Your search conversation")}</p>
          <p className="break-words text-sm leading-6 text-neutral-700">{q || [typeLabel, max && t("Maximum USD ") + max].filter(Boolean).join(" · ") || t("Catalog search")}</p>
          {followUps.map((message, index) => <div key={index} className="ml-4 rounded bg-[#f3f3f3] px-3 py-2 text-sm break-words">{message}</div>)}
          <Link href={"/find?" + (() => { const p = new URLSearchParams({q,type,max}); followUps.slice(0,-1).forEach(m => p.append("refine",m)); return p.toString(); })()} className="inline-flex min-h-11 items-center text-sm underline">{t("Undo last refinement")}</Link>
        </div>}
        {criteria.issue && followUps.length > 0 && <Link href={contact} className="mb-3 inline-flex min-h-11 items-center text-sm underline">{t("Ask Poykee directly")}</Link>}
        {criteria.issue || !hasCriteria ? (
          <div className="rounded border border-[#b5b5b5] bg-[#fafafa] p-5 text-sm leading-6" role="status">{criteria.issue ? t(criteria.issue) : t("Add a subject, artwork type or budget to search.")}</div>
        ) : catalog === null ? (
          <div className="rounded border border-neutral-200 bg-white p-6" role="status">
            <h2 className="text-xl font-medium">{t("The collection is temporarily unavailable.")}</h2>
            <p className="mt-2 text-neutral-600">{t("Please try again or send Poykee your request.")}</p>
            <Link className="mt-4 inline-block underline" href={contact}>{t("Contact Poykee")}</Link>
          </div>
        ) : <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-full">
              <h2 className="text-2xl font-light">{matches.length} {matches.length === 1 ? t("catalog match") : t("catalog matches")}</h2>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {[typeLabel, ...criteria.subjects.map(t), ...criteria.terms, criteria.maxPrice !== null ? (criteria.exclusive ? t("Under ") : t("Up to ")) + dollars.format(criteria.maxPrice) : null].filter(Boolean).map((criterion, i) =>
                  <span className="max-w-full break-words rounded bg-[#f3f3f3] px-3 py-1" key={i}>{criterion}</span>)}
              </div>
            </div>
            <Link href="/find" className="text-sm underline">{t("Clear search")}</Link>
          </div>
          {followUps.length < MAX_FOLLOW_UPS ? <form action="/find#search-results" method="get" className="mt-6 rounded-lg border border-[#d6d6d6] bg-white p-4">
            <input type="hidden" name="q" value={q} /><input type="hidden" name="type" value={type} /><input type="hidden" name="max" value={max} />
            {followUps.map((message,index) => <input key={index} type="hidden" name="refine" value={message} />)}
            <label htmlFor="finder-refinement" className="block text-sm font-medium">{t("Refine your search")}</label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input id="finder-refinement" name="refine" required maxLength={160} placeholder={t("e.g. Only drawings, or under $200")} className="min-h-12 min-w-0 flex-1 rounded border border-neutral-300 px-3 text-base" />
              <button type="submit" className="min-h-12 rounded bg-[#171717] px-5 font-medium text-white">{t("Refine")}</button>
            </div>
            <p className="mt-2 text-xs leading-5 text-neutral-600">{t("Change the type or budget, or add a subject. Other criteria remain active. Start a new search to reset them.")}</p>
          </form> : <p className="mt-4 text-sm text-neutral-600">{t("You can start a new search to reset the conversation.")}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <TradeSelectionLink request={request} label={t("Review my artwork selection")} className="inline-flex min-h-11 items-center rounded border border-[#171717] px-4 text-sm font-medium" />
            {tradePortalEnabled() && <Link href={"/trade/account/searches?"+new URLSearchParams({
              q: [...criteria.subjects,...criteria.terms, ...(criteria.exclusive && criteria.maxPrice!==null ? ["under $"+criteria.maxPrice] : [])].join(" "),
              type: criteria.artType,
              max: criteria.maxPrice!==null && !criteria.exclusive ? String(criteria.maxPrice) : "",
            }).toString()} className="inline-flex min-h-11 items-center rounded border border-[#171717] px-4 text-sm font-medium">{t("Save this search")}</Link>}
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-neutral-600">{verifiedStockEnabled() ? t("These results match the verified stock register and published catalog. Availability, dimensions, condition and final price still require confirmation.") : t("These are matches from our published catalog, not a confirmed physical stock check. Prices are listed in USD before shipping. Please enquire to confirm availability, dimensions, condition and price.")}</p>
          {results.length ? <>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
              {results.map(product => {const size=documentedSizeCm(product.description);return (
                <article className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white" key={product.id}>
                  <div className="relative aspect-[4/5] bg-[#f3f3f3]">
                    <CatalogThumbnail src={product.imageUrls[0]} alt={product.name}/>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
                    <h3 className="break-words text-sm font-medium leading-5 sm:leading-6">{localizeDimensions(product.name,locale)}</h3>
                    {size&&<p className="mt-1 text-xs text-neutral-600">{formatSizeCm(size,locale)}</p>}
                    <p className="mt-2 text-lg">{product.price > 0 ? dollars.format(product.price) : t("Price on request")}</p>
                    <div className="mt-auto space-y-2 pt-4">
                      <SelectArtwork id={product.id} />
                      <Link href={"/contact?" + new URLSearchParams({ artwork: product.name.slice(0, 240) + " (ref: " + (product.sku || product.slug).slice(0, 120) + ")", request: request.slice(0, 320) }).toString()} className="flex min-h-11 items-center justify-center rounded bg-[#171717] px-2 py-2.5 text-center text-sm font-medium text-white hover:bg-[#000000]">{t("Ask about this artwork")}</Link>
                      <Link href={"/products/" + encodeURIComponent(product.slug)} className="flex min-h-11 items-center justify-center text-center text-sm underline">{t("View catalog details")}</Link>
                    </div>
                  </div>
                </article>
              )})}
            </div>
            {pages > 1 && <nav aria-label={t("Search results pages")} className="mt-8 flex items-center justify-center gap-5 text-sm">
              {page > 1 && <Link className="underline" href={pageLink(page - 1)}>{t("Previous")}</Link>}
              <span>{t("Page")} {page} {t("of")} {pages}</span>
              {page < pages && <Link className="underline" href={pageLink(page + 1)}>{t("Next")}</Link>}
            </nav>}
          </> : <div className="mt-8 rounded-lg border border-neutral-200 bg-white p-8">
            <h3 className="text-xl font-medium">{t("No exact matches in our online collection.")}</h3>
            <p className="mt-3 text-neutral-600">{t("We may have additional works that are not yet online. Send us your request or try fewer criteria.")}</p>
          </div>}
        </>}
        {catalog !== null && !criteria.issue && hasCriteria && <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-lg border border-[#d6d6d6] bg-[#f3f3f3] p-6 md:flex-row md:flex-wrap md:items-center">
          <div className="min-w-0"><h3 className="font-medium">{t("Looking for more, or buying for a shop?")}</h3><p className="mt-1 text-sm text-neutral-700">{t("Tell us what you need and we can prepare a selection for you.")}</p></div>
          <Link href={contact} className="shrink-0 rounded border border-[#171717] px-5 py-3 text-sm font-medium hover:bg-white">{t("Send my request")}</Link>
          <TradeSelectionLink request={request} label={t("Request a trade quote")} className="inline-flex min-h-11 items-center rounded bg-[#171717] px-5 py-3 text-sm font-medium text-white" />
        </div>}
      </section>}
    </main>
  );
}
