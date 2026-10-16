import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { getProductBySlug } from "@/lib/products";
import PayPalCheckout from "@/components/PayPalCheckout";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

async function findDatabaseProduct(slug: string, sku?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) return null;

  const supabase = createClient(url, key);

  const fields =
    "id,slug,title,description,price,image_url,category,inventory,published,sku";

  if (sku) {
    const { data, error } = await supabase
      .from("products")
      .select(fields)
      .eq("sku", sku)
      .maybeSingle();

    if (error) {
      console.error("Product SKU lookup failed:", error.message);
    }

    if (data) return data;
  }

  const { data, error } = await supabase
    .from("products")
    .select(fields)
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    console.error("Product slug lookup failed:", error.message);
  }

  return data;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = getProductBySlug(slug);

  if (!product) {
    return {
      title: "Artwork | Poykee",
      robots: { index: false },
    };
  }

  return {
    title: product.name,
    description:
      product.description.slice(0, 155) ||
      `${product.name} — antique and vintage art at Poykee.`,
    alternates: {
      canonical: `https://poykee.com/products/${product.slug}`,
    },
  };
}

export default async function ProductPage({ params }: PageProps) {
  const { slug } = await params;

  const localProduct = getProductBySlug(slug);

  const dbProduct = await findDatabaseProduct(
    slug,
    localProduct?.sku
  );

  if (!localProduct && !dbProduct) {
    notFound();
  }

  const title =
    dbProduct?.title || localProduct?.name || "Artwork";

  const description =
    dbProduct?.description ||
    localProduct?.description ||
    "Contact us for more information about this artwork.";

  const price =
    dbProduct?.price ?? localProduct?.price ?? 0;

  const images =
    localProduct?.imageUrls?.length
      ? localProduct.imageUrls
      : dbProduct?.image_url
        ? [dbProduct.image_url]
        : [];

  const collections =
    localProduct?.collection?.length
      ? localProduct.collection
      : dbProduct?.category
        ? [dbProduct.category]
        : [];

  const available =
    !!dbProduct &&
    dbProduct.published === true &&
    Number(dbProduct.inventory) > 0;

  return (
    <main className="min-h-screen bg-white text-neutral-950">
      <section className="mx-auto grid max-w-7xl gap-12 px-6 py-12 lg:grid-cols-2">
        <div className="space-y-6">
          {images.length ? (
            images.slice(0, 10).map((image, index) => (
              <div
                key={`${image}-${index}`}
                className="bg-neutral-100"
              >
                <Image
                  src={image}
                  alt={`${title} image ${index + 1}`}
                  width={1000}
                  height={1200}
                  className="h-auto w-full object-contain"
                />
              </div>
            ))
          ) : (
            <div className="aspect-[4/5] bg-neutral-100" />
          )}
        </div>

        <div className="lg:sticky lg:top-8 lg:self-start">
          {collections.length > 0 && (
            <p className="text-sm uppercase tracking-[0.3em] text-neutral-500">
              {collections.join(" • ")}
            </p>
          )}

          <h1 className="mt-4 text-4xl font-light leading-tight">
            {title}
          </h1>

          {price > 0 && (
            <p className="mt-6 text-2xl">
              ${Number(price).toLocaleString()}
            </p>
          )}

          <div className="mt-8 border-y border-neutral-200 py-6">
            <p className="whitespace-pre-line leading-8 text-neutral-700">
              {description}
            </p>
          </div>

          {localProduct?.sku && (
            <p className="mt-6 text-sm text-neutral-500">
              SKU: {localProduct.sku}
            </p>
          )}

          <Link
            href={`/contact?artwork=${encodeURIComponent(title)}`}
            className="mt-6 block w-full border border-neutral-950 px-8 py-4 text-center text-sm uppercase tracking-[0.2em] hover:bg-neutral-50"
          >
            Ask about this artwork
          </Link>

          {available && dbProduct ? (
            <PayPalCheckout
              productId={dbProduct.id}
              clientId={process.env.PAYPAL_CLIENT_ID!}
            />
          ) : (
            <div className="mt-8 bg-neutral-100 px-8 py-4 text-center text-sm uppercase tracking-[0.2em]">
              Contact us for availability
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
