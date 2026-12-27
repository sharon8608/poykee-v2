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
      <div className="poykee-hero-content mx-auto max-w-3xl px-5 py-14 text-center sm:px-10 sm:py-20 lg:py-24">
        <p className="text-xs font-medium uppercase tracking-[.19em] text-neutral-500">{t("Antique & vintage art")}</p>
        <h1 className="mt-4 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{t("The art of collecting.")}</h1>
        <p className="mx-auto mt-5 max-w-lg text-base leading-7 text-neutral-600">{t("Discover original paintings, drawings, prints and photography, individually selected for collectors and interiors.")}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/products" className="btn btn-primary">{t("Explore the collection")}</Link><Link href="/find" className="btn btn-secondary">{t("Find me an artwork")}</Link></div>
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
