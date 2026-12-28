import { getT, getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import type {Metadata} from "next";
import ProductGrid from "@/components/ProductGrid";
import CatalogSearch from "@/components/CatalogSearch";
import { getLiveProducts } from "@/lib/catalog";
import { categories, filterCatalog, catalogSort, maxSizeCm } from "@/lib/catalog-filters";

export const dynamic = "force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}):Promise<Metadata>{
  const p=await searchParams;
  const filtered=Boolean(p.q||p.min||p.max||p.size||(p.sort&&p.sort!=="default")), category=categories.find(c=>c.value===p.category), title=category?.value?category.label+" — Antique & vintage art":"Antique & Vintage Art Collection";
  const params=new URLSearchParams();if(category?.value)params.set("category",category.value);if(typeof p.page==="string"&&/^[2-9]\d*$|^1\d+$/.test(p.page))params.set("page",p.page);
  return{title,description:"Browse original antique paintings, vintage drawings, prints and photography from Poykee.",alternates:{canonical:"/products"+(params.size?"?"+params:"")},robots:{index:!filtered,follow:true}};
}
const PAGE_SIZE = 48;

function scalar(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

function price(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export default async function ProductsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t=await getT(),fr=(await getLocale())==="fr";
  const params = await searchParams;
  const q = scalar(params.q).trim().slice(0, 150);
  const active = categories.find(item => item.value === scalar(params.category).toLowerCase()) || categories[0];
  const min = price(scalar(params.min));
  const max = price(scalar(params.max));
  const sizeRaw=scalar(params.size),unit=scalar(params.unit)==="in"?"in":scalar(params.unit)==="cm"?"cm":fr?"cm":"in";
  const sizeLimit=maxSizeCm(sizeRaw,unit),sort=catalogSort(scalar(params.sort));
  const displaySize=sizeLimit===null?"":String(Math.round(sizeLimit*(fr?1:1/2.54)*100)/100);
  const invalidRange = min !== null && max !== null && min > max;
  const all = await getLiveProducts().catch(() => null);
  const products = all && !invalidRange ? filterCatalog(all, q, active.value, min, max,sizeLimit,sort) : [];
  const pageCount = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const requested = Number.parseInt(scalar(params.page), 10);
  const page = Math.min(pageCount, Math.max(1, Number.isFinite(requested) ? requested : 1));
  function href(category: string, pageNumber = 1) {
    const search = new URLSearchParams();
    if (category) search.set("category", category);
    if (q) search.set("q", q);
    if (min !== null) search.set("min", String(min));
    if (max !== null) search.set("max", String(max));
    if(sizeLimit!==null){search.set("size",sizeRaw);search.set("unit",unit);}
    if(sort!=="default")search.set("sort",sort);
    if (pageNumber > 1) search.set("page", String(pageNumber));
    const suffix = search.toString();
    return suffix ? `/products?${suffix}` : "/products";
  }

  return (
    <main className="min-h-screen bg-white text-neutral-950">
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12">
        <p className="text-sm uppercase tracking-[0.3em] text-neutral-500">{t("Collection")}</p>
        <h1 className="mt-3 text-3xl font-light sm:text-5xl">{t(active.label)}</h1>
        <div className="mt-8">
          <CatalogSearch key={href(active.value)} query={q} category={active.value}
            min={min === null ? "" : String(min)} max={max === null ? "" : String(max)} longest={displaySize} sort={sort} filters />
          {(q || min !== null || max !== null || sizeLimit!==null || sort!=="default" || active.value) && (
            <Link className="mt-3 inline-block text-sm underline text-neutral-600" href="/products">{t("Clear all filters")}</Link>
          )}
        </div>
        <div className="mt-6 flex flex-wrap gap-3 border-b border-neutral-200 pb-6">
          {categories.map(item => (
            <Link key={item.value} href={href(item.value)} aria-current={item.value === active.value ? "page" : undefined}
              className={item.value === active.value
                ? "border border-black bg-black inline-flex min-h-11 items-center px-3 py-2 text-xs uppercase sm:px-5 sm:text-sm tracking-wide text-white"
                : "border border-neutral-300 inline-flex min-h-11 items-center px-3 py-2 text-xs uppercase sm:px-5 sm:text-sm tracking-wide hover:border-black"}>
              {t(item.label)}
            </Link>
          ))}
        </div>
        {!all ? (
          <p className="mt-10 py-10 text-center text-neutral-600">{t("The collection is temporarily unavailable. Please try again shortly.")}</p>
        ) : invalidRange ? (
          <p className="mt-10 text-neutral-600">{t("Minimum price must not exceed maximum price.")}</p>
        ) : (
          <>
            <p className="mt-6 text-sm text-neutral-500">{products.length} {t("available works")}{q ? ` ${t("matching")} “${q}”` : ""}</p>
            {sizeLimit!==null&&<p className="mt-2 text-xs text-neutral-600">{fr?"Seules les œuvres aux dimensions documentées et cohérentes sont affichées.":"Only works with consistent, documented measurements are shown."}</p>}
            <div className="mt-8">
              {products.length ? <ProductGrid products={products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)} /> :
                <p className="py-20 text-center text-neutral-500">{t("No works match your search. Try another keyword or remove a filter.")}</p>}
            </div>
            {pageCount > 1 && (
              <nav aria-label={t("Collection pages")} className="mt-10 flex flex-wrap items-center justify-center gap-3">
                {page > 1 ? <Link className="border px-4 py-2" href={href(active.value, page - 1)}>{t("Previous")}</Link> :
                  <span className="text-neutral-400">{t("Previous")}</span>}
                <span className="text-sm text-neutral-600">{t("Page")} {page} {t("of")} {pageCount}</span>
                {page < pageCount ? <Link className="border px-4 py-2" href={href(active.value, page + 1)}>{t("Next")}</Link> :
                  <span className="text-neutral-400">{t("Next")}</span>}
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  );
}
