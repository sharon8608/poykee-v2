import { getT, getLocale } from "@/lib/i18n/server";
import type { Metadata } from "next";
import CatalogThumbnail from "@/components/CatalogThumbnail";
import {documentedSizeCm,formatSizeCm,localizeDimensions} from "@/lib/dimensions";
import Link from "next/link";
import { getActor, tradePortalEnabled, tradeWritesEnabled } from "@/lib/auth/server";
import { getConciergeProducts, verifiedStockEnabled } from "@/lib/concierge/stock-store";
import { selectionIds, selectedCatalogWorks } from "@/lib/concierge/trade";
import { RemoveArtwork, RestoreSelection } from "@/components/TradeSelection";
import {negotiationEnabled} from "@/lib/concierge/negotiation-flags";
import TradeRequestForm from "@/components/TradeRequestForm";

export const metadata: Metadata = { title: "Trade & artwork selection", description: "Source antique and vintage artwork for your business. Prepare a curated selection and request a trade quote from Poykee.", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default async function TradePage({ searchParams }: { searchParams: Promise<{ item?: string | string[]; request?: string | string[]; payment?: string | string[] }> }) {
  const t=await getT(),lang=await getLocale();
  const params = await searchParams;
  const portal = tradePortalEnabled();
  const actor = portal ? await getActor() : null;
  const canSave = actor?.role === "trade" && tradeWritesEnabled();
  const ids = selectionIds(typeof params.item === "string" ? [params.item] : (params.item ?? []));
  const bankRequested=params.payment==="bank";
  const request = typeof params.request === "string" ? params.request.slice(0, 500) : "";
  const catalog = ids.length ? await getConciergeProducts().catch(() => null) : [];
  const works = catalog ? selectedCatalogWorks(catalog, ids) : [];
  const unavailable = ids.length - works.length;
  const publicWorks = works.map(work => ({ id: work.id, name: work.name, reference: work.sku || work.slug, slug: work.slug, price: work.price }));
  const total = works.reduce((sum, work) => sum + Math.max(0, work.price), 0);
  return <main className="min-h-screen bg-[#fafafa] text-neutral-950">
    <section className="border-b border-[#d6d6d6] bg-[#f3f3f3]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-16">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#454545]">{t("Poykee · Trade enquiries")}</p>
        <h1 className="mt-3 text-3xl font-light tracking-tight sm:text-5xl">{t("Art for your business")}</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-neutral-700">{t("For antique dealers, vintage shops, galleries and interior designers. Select works you love or tell us what you need, and request a personalised quote.")}</p>
        <Link href="/find" className="mt-5 inline-flex min-h-11 items-center rounded bg-[#171717] px-5 py-3 text-sm font-medium text-white">{t("Explore the collection")}</Link>
        <Link href="/assistant/selection" className="ml-0 mt-3 inline-flex min-h-11 items-center border border-neutral-400 px-4 text-sm font-medium sm:ml-3">{lang==="fr"?"Composer ma sélection par budget":"Build a selection by budget"}</Link>
        {portal && <Link href={actor?.role === "trade" ? "/trade/account" : "/trade/login"} className="ml-0 mt-3 inline-flex min-h-11 items-center px-4 text-sm font-medium underline sm:ml-3 sm:mt-5">{actor?.role === "trade" ? t("My trade account") : t("Trade account sign in")}</Link>}
      </div>
    </section>
    <section className="mx-auto grid max-w-7xl min-w-0 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-10 lg:py-12">
      <div className="min-w-0">
        <h2 className="text-2xl font-light">{t("Your selection")} {works.length ? "(" + works.length + ")" : ""}</h2>
        {negotiationEnabled()&&works.length>0&&unavailable===0&&<Link href={"/negotiation?"+new URLSearchParams(works.map(w=>["item",w.id])).toString()} className="mt-3 inline-flex min-h-12 items-center rounded border border-[#171717] bg-white px-4 text-sm font-medium">{t("Make an offer for the selection")}</Link>}
        <p className="mt-2 text-sm leading-6 text-neutral-600">{verifiedStockEnabled() ? t("Selection checked against the verified stock register. This is not a reservation; final availability still requires confirmation.") : t("A selection is not a reservation or order. Physical availability is always subject to confirmation.")}</p>
        {catalog === null ? <p role="status" className="mt-4 rounded border border-neutral-200 bg-white p-4">{t("The catalog is temporarily unavailable. Please try again to verify your selection.")}</p> : unavailable > 0 && <p role="status" className="mt-4 rounded border border-[#b5b5b5] bg-[#fafafa] p-4 text-sm">{unavailable} {t("selected work(s) are not currently eligible for a quote request. They have been excluded from the quote request.")}</p>}
        <div className="mt-4 space-y-3">
          {works.map(work => {const size=documentedSizeCm(work.description);return <article key={work.id} className="flex min-w-0 gap-3 rounded-lg border border-neutral-200 bg-white p-3">
            <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded bg-[#f3f3f3] sm:w-24">
              <CatalogThumbnail src={work.imageUrls[0]} alt={work.name}/>
            </div>
            <div className="min-w-0 flex-1">
              <Link href={"/products/" + encodeURIComponent(work.slug)} className="block break-words text-sm font-medium leading-5 underline">{localizeDimensions(work.name,lang)}</Link>
              {size&&<p className="mt-1 text-xs text-neutral-600">{formatSizeCm(size,lang)}</p>}
              <p className="mt-2 text-sm">{work.price > 0 ? dollars.format(work.price) : t("Price on request")}</p>
              <RemoveArtwork id={work.id} current={ids} request={request} />
            </div>
          </article>})}
        </div>
        {!works.length && catalog !== null && <div className="mt-4 rounded-lg border border-neutral-200 bg-white p-5 text-sm text-neutral-600">{t("No selected works yet. You can still tell us about the artworks you want.")}</div>}
        {works.length > 0 && <div className="mt-4 rounded-lg bg-[#f3f3f3] p-4">
          <p className="text-sm text-neutral-600">{works.some(work => !(work.price > 0)) ? t("Subtotal of priced works") : t("Current listed-price subtotal")} (USD)</p>
          <p className="mt-1 text-2xl font-medium">{dollars.format(total)}</p>
          <p className="mt-2 text-xs leading-5 text-neutral-600">{t("Not a trade quote. Final prices and shipping are confirmed separately.")}</p>
        </div>}
        <div className="mt-5 flex flex-wrap gap-3">
          <RestoreSelection request={request} current={ids} />
          <Link href="/find" className="inline-flex min-h-11 items-center text-sm font-medium underline">{t("Find more artworks")}</Link>
        </div>
      </div>
      <div className="min-w-0">
        <h2 className="text-2xl font-light">{t("Request a trade quote")}</h2>
        <div className="mt-4"><TradeRequestForm key={ids.join(",")+request+bankRequested} bankRequested={bankRequested} works={publicWorks} request={request} blocked={catalog === null} canSave={canSave} /></div>
      </div>
    </section>
  </main>;
}
