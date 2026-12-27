import Link from "next/link";
import ProductGrid from "@/components/ProductGrid";
import CatalogSearch from "@/components/CatalogSearch";
import { getLiveProducts } from "@/lib/catalog";
import { getFeaturedProducts } from "@/lib/products";
import { getT } from "@/lib/i18n/server";
export const dynamic = "force-dynamic";
export default async function Home() {
  const t=await getT();
  const all=await getLiveProducts().catch(()=>null);
  const products=all?getFeaturedProducts(16,all):[];
  return <main className="min-h-screen bg-white text-neutral-950">
    <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6"><CatalogSearch /></section>
    <section className="poykee-hero border-y border-neutral-200">
      <div className="poykee-hero-content mx-auto max-w-7xl px-5 py-11 sm:px-10 sm:py-14 lg:px-16 lg:py-16">
        <p className="poykee-hero-kicker">{t("Antique & vintage art")}</p>
        <h1 className="poykee-hero-title">{t("The art of collecting.")}</h1>
        <div className="poykee-hero-copy">
          <p className="text-base leading-7 text-neutral-600">{t("Discover original paintings, drawings, prints and photography, individually selected for collectors and interiors.")}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3"><Link href="/products" className="btn poykee-hero-button">{t("Explore the collection")} <span aria-hidden="true" className="ml-3">↗</span></Link><Link href="/find" className="poykee-hero-link">{t("Find me an artwork")} <span aria-hidden="true" className="ml-1">→</span></Link></div>
        </div>
      </div>
    </section>
    <section className="border-b border-neutral-200">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-7 sm:px-6 md:flex-row md:items-center">
        <div><h2 className="text-2xl">{t("Looking for something specific?")}</h2><p className="mt-1 text-sm text-neutral-600">{t("Tell us what you are looking for and discover matching artwork in our collection.")}</p></div>
        <Link href="/trade" className="btn btn-secondary shrink-0">{t("For trade buyers")}</Link>
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-4 py-9 sm:px-6 md:py-14">
      <div className="mb-7 flex items-end justify-between gap-3"><h2 className="text-3xl sm:text-4xl">{t("Featured works")}</h2><Link href="/products" className="text-sm font-medium underline underline-offset-4">{t("View all")} →</Link></div>
      {all?<ProductGrid products={products}/>:<p className="py-8 text-neutral-500">{t("The collection is temporarily unavailable. Please try again shortly.")}</p>}
    </section>
  </main>;
}
