import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLiveProductBySlug } from "@/lib/catalog";
import PayPalCheckout from "@/components/PayPalCheckout";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getLiveProductBySlug(slug);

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

  const product = await getLiveProductBySlug(slug);
  if (!product) notFound();
  const { name: title, price, imageUrls: images, collection: collections } = product;
  const description = product.description || "Contact us for more information about this artwork.";
  const available = product.visible && product.inventory > 0 && price > 0;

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

          {product.sku && (
            <p className="mt-6 text-sm text-neutral-500">
              SKU: {product.sku}
            </p>
          )}

          <Link
            href={`/contact?artwork=${encodeURIComponent(title)}`}
            className="mt-6 block w-full border border-neutral-950 px-8 py-4 text-center text-sm uppercase tracking-[0.2em] hover:bg-neutral-50"
          >
            Ask about this artwork
          </Link>

          {available ? (
            <PayPalCheckout
              productId={product.id}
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
