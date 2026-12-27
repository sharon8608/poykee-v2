import Link from "next/link";
import Image from "next/image";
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
  const hero=products.find(p=>p.imageUrls[0]);
  return <main className="min-h-screen bg-white text-neutral-950">
    <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6"><CatalogSearch /></section>
    <section className="border-y border-neutral-200 bg-neutral-50">
      <div className={hero?"mx-auto grid max-w-7xl items-center gap-0 md:grid-cols-2":"mx-auto max-w-3xl text-center"}>
        <div className="px-6 py-12 sm:px-12 sm:py-16 md:px-10 lg:px-20">
          <p className="text-xs font-medium uppercase tracking-[.19em] text-neutral-500">{t("Antique & vintage art")}</p>
          <h1 className="mt-3 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{t("The art of collecting.")}</h1>
          <p className={"mt-5 max-w-md text-base leading-7 text-neutral-600"+(!hero?" mx-auto":"")}>{t("Discover original paintings, drawings, prints and photography, individually selected for collectors and interiors.")}</p>
          <div className={"mt-7 flex flex-wrap gap-3"+(!hero?" justify-center":"")}><Link href="/products" className="btn btn-primary">{t("Explore the collection")}</Link><Link href="/find" className="btn btn-secondary">{t("Find me an artwork")}</Link></div>
        </div>
        {hero&&<Link href={"/products/"+encodeURIComponent(hero.slug)} className="relative block min-h-[300px] overflow-hidden bg-neutral-100 md:h-[450px]" aria-label={hero.name}>
          <Image src={hero.imageUrls[0]} alt={hero.name} fill priority sizes="(max-width: 767px) 100vw, 50vw" className="object-contain p-5 sm:p-8"/>
        </Link>}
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
