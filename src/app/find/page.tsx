import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getLiveProducts } from "@/lib/catalog";
import { artTypes, parseCriteria, searchArtworks } from "@/lib/concierge/search";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Find me an artwork",
  description: "Describe the antique artwork you are looking for and find matches in the Poykee collection.",
  robots: { index: false, follow: true },
};

type Params = { q?: string | string[]; type?: string | string[]; max?: string | string[]; page?: string | string[] };
const value = (input: string | string[] | undefined) => typeof input === "string" ? input : "";
const PAGE_SIZE = 12;
const examples = ["Religious paintings under $400", "French portraits under $250", "Nude drawings", "Seascapes"];
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export default async function FindPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = value(params.q).slice(0, 240);
  const type = value(params.type).slice(0, 30);
  const max = value(params.max).slice(0, 20);
  const criteria = parseCriteria(q, type, max);
  const searched = Boolean(q.trim() || type || max.trim());
  const hasCriteria = Boolean(criteria.artType || criteria.subjects.length || criteria.terms.length || criteria.maxPrice !== null);
  // Do not load the catalog for invalid or empty searches. Never substitute a stale CSV.
  const catalog = searched && hasCriteria && !criteria.issue ? await getLiveProducts().catch(() => null) : [];
  const matches = catalog ? searchArtworks(catalog, criteria) : [];
  const pages = Math.ceil(matches.length / PAGE_SIZE);
  const page = Math.max(1, Math.min(pages || 1, Math.floor(Number(value(params.page))) || 1));
  const results = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const typeLabel = artTypes.find(item => item.value === criteria.artType)?.label;
  const request = [q, typeLabel, max ? "Maximum USD " + max : ""].filter(Boolean).join(" · ");
  const contact = "/contact?" + new URLSearchParams({ request }).toString();
  function pageLink(number: number) {
    return "/find?" + new URLSearchParams({ q, type, max, page: String(number) }).toString();
  }

  return (
    <main className="min-h-screen bg-[#f8f7f4] text-neutral-950">
      <section className="border-b border-[#cdd7cc] bg-[#e6ebe4]">
        <div className="mx-auto max-w-5xl px-6 py-12 md:py-16">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#496254]">Poykee · Personal art finder</p>
          <h1 className="mt-4 text-4xl font-light tracking-tight md:text-6xl">Find me an artwork</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-neutral-700 md:text-lg">
            Tell us what you are looking for. Explore matching works from our online collection, whether you collect, decorate or buy for your shop.
          </p>
          <form method="get" action="/find" className="mt-8 rounded-lg border border-[#c6d2c7] bg-white p-5 shadow-sm md:p-7">
            <label htmlFor="finder-query" className="block text-sm font-medium">Describe your search (English or French)</label>
            <textarea id="finder-query" name="q" defaultValue={q} maxLength={240} rows={2}
              placeholder="e.g. Religious paintings under $400"
              className="mt-2 min-h-20 w-full resize-y rounded border border-neutral-300 bg-white p-3 text-base focus:border-[#496254] focus:outline-none focus:ring-2 focus:ring-[#c6d2c7]" />
            <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <div>
                <label htmlFor="finder-type" className="block text-sm font-medium">Artwork type</label>
                <select id="finder-type" name="type" defaultValue={type} className="mt-2 h-12 w-full rounded border border-neutral-300 bg-white px-3">
                  <option value="">Any / detect from search</option>
                  {artTypes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="finder-budget" className="block text-sm font-medium">Maximum price (USD)</label>
                <input id="finder-budget" type="number" name="max" min="0.01" step="0.01" defaultValue={max} placeholder="Optional" className="mt-2 h-12 w-full rounded border border-neutral-300 px-3" />
              </div>
              <button className="h-12 rounded bg-[#344d40] px-7 font-medium text-white transition hover:bg-[#263d30]" type="submit">Find artworks</button>
            </div>
          </form>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-1 text-neutral-600">Try:</span>
            {examples.map(example => <Link key={example} href={"/find?" + new URLSearchParams({ q: example }).toString()}
              className="rounded-full border border-[#aebfb0] bg-white/60 px-3 py-1.5 hover:bg-white">{example}</Link>)}
          </div>
        </div>
      </section>

      {searched && <section className="mx-auto max-w-7xl px-6 py-10" aria-live="polite">
        {criteria.issue || !hasCriteria ? (
          <div className="rounded border border-[#d8c7a4] bg-[#fffcf4] p-5 text-sm leading-6" role="status">{criteria.issue || "Add a subject, artwork type or budget to search."}</div>
        ) : catalog === null ? (
          <div className="rounded border border-neutral-200 bg-white p-6" role="status">
            <h2 className="text-xl font-medium">The collection is temporarily unavailable.</h2>
            <p className="mt-2 text-neutral-600">Please try again or send Poykee your request.</p>
            <Link className="mt-4 inline-block underline" href={contact}>Contact Poykee</Link>
          </div>
        ) : <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-light">{matches.length} {matches.length === 1 ? "catalog match" : "catalog matches"}</h2>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {[typeLabel, ...criteria.subjects, ...criteria.terms, criteria.maxPrice !== null ? (criteria.exclusive ? "Under " : "Up to ") + dollars.format(criteria.maxPrice) : null].filter(Boolean).map((criterion, i) =>
                  <span className="rounded bg-[#e6ebe4] px-3 py-1" key={i}>{criterion}</span>)}
              </div>
            </div>
            <Link href="/find" className="text-sm underline">Clear search</Link>
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-neutral-600">These are matches from our published catalog, not a confirmed physical stock check. Prices are listed in USD before shipping. Please enquire to confirm availability, dimensions, condition and price.</p>
          {results.length ? <>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {results.map(product => (
                <article className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white" key={product.id}>
                  <div className="relative aspect-[4/5] bg-[#eeece7]">
                    <Image src={product.imageUrls[0]} alt={product.name} fill sizes="(max-width: 640px) 95vw, (max-width: 1024px) 45vw, 25vw" className="object-contain p-3" />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="text-sm font-medium leading-6">{product.name}</h3>
                    <p className="mt-2 text-lg">{product.price > 0 ? dollars.format(product.price) : "Price on request"}</p>
                    <div className="mt-auto pt-5">
                      <Link href={"/contact?" + new URLSearchParams({ artwork: product.name.slice(0, 240) + " (ref: " + (product.sku || product.slug).slice(0, 120) + ")", request: request.slice(0, 320) }).toString()} className="block rounded bg-[#344d40] px-3 py-3 text-center text-sm font-medium text-white hover:bg-[#263d30]">Ask about this artwork</Link>
                      <Link href={"/products/" + encodeURIComponent(product.slug)} className="mt-3 block text-center text-sm underline">View catalog details</Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {pages > 1 && <nav aria-label="Search results pages" className="mt-8 flex items-center justify-center gap-5 text-sm">
              {page > 1 && <Link className="underline" href={pageLink(page - 1)}>Previous</Link>}
              <span>Page {page} of {pages}</span>
              {page < pages && <Link className="underline" href={pageLink(page + 1)}>Next</Link>}
            </nav>}
          </> : <div className="mt-8 rounded-lg border border-neutral-200 bg-white p-8">
            <h3 className="text-xl font-medium">No exact matches in our online collection.</h3>
            <p className="mt-3 text-neutral-600">We may have additional works that are not yet online. Send us your request or try fewer criteria.</p>
          </div>}
        </>}
        {catalog !== null && !criteria.issue && hasCriteria && <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-lg border border-[#c6d2c7] bg-[#e6ebe4] p-6 md:flex-row md:items-center">
          <div><h3 className="font-medium">Looking for more, or buying for a shop?</h3><p className="mt-1 text-sm text-neutral-700">Tell us what you need and we can prepare a selection for you.</p></div>
          <Link href={contact} className="shrink-0 rounded border border-[#344d40] px-5 py-3 text-sm font-medium hover:bg-white">Send my request</Link>
        </div>}
      </section>}
    </main>
  );
}
