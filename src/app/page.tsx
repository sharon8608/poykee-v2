import Link from "next/link";
import Image from "next/image";
import ProductGrid from "@/components/ProductGrid";
import CatalogSearch from "@/components/CatalogSearch";
import { getLiveProducts } from "@/lib/catalog";
import { getFeaturedProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function Home() {
  const all = await getLiveProducts().catch(() => null);
  const products = all ? getFeaturedProducts(16, all) : [];

  return (
    <main className="min-h-screen bg-white text-neutral-950">

      <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6"><CatalogSearch /></section>

      <section className="w-full bg-[#93a79d]">
        <Link href="/products" className="block">
          <Image
            src="/poykee-banner.png"
            width={1125}
            height={461}
            priority
            sizes="100vw"
            alt="Poykee — The Art of Collecting"
            className="h-auto w-full object-cover"
          />
        </Link>
      </section>

      <section className="border-y border-[#c6d2c7] bg-[#e6ebe4]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 px-4 py-6 sm:px-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-light">Looking for something specific?</h2>
            <p className="mt-2 text-sm text-neutral-700">Tell us what you are looking for and discover matching artwork in our collection.</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href="/find" className="inline-flex min-h-12 items-center justify-center rounded bg-[#344d40] px-5 py-3 text-sm font-medium text-white hover:bg-[#263d30]">Find me an artwork</Link>
            <Link href="/trade" className="inline-flex min-h-12 items-center justify-center rounded border border-[#344d40] px-5 py-3 text-sm font-medium text-[#344d40] hover:bg-white">For trade buyers</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-neutral-500">
              New selection
            </p>
            <h2 className="mt-2 text-3xl font-light">Featured works</h2>
          </div>

          <Link
            href="/products"
            className="text-sm uppercase tracking-wide text-neutral-500 hover:text-black"
          >
            View all →
          </Link>
        </div>

        {all ? <ProductGrid products={products} /> : <p className="py-8 text-neutral-500">The collection is temporarily unavailable. Please try again shortly.</p>}
      </section>
    </main>
  );
}
