import { getT } from "@/lib/i18n/server";
import ArtworkPhoto from "@/components/ArtworkPhoto";
import RoomPreview from "@/components/RoomPreview";
import {documentedSizeCm,formatSizeCm,localizeDimensions} from "@/lib/dimensions";
import {getLocale} from "@/lib/i18n/server";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLiveProductBySlug } from "@/lib/catalog";
import { SelectArtwork, TradeSelectionLink } from "@/components/TradeSelection";
import {negotiationEnabled} from "@/lib/concierge/negotiation-flags";
import {catalogueCheckoutEnabled,legacyCheckoutPaused} from "@/lib/checkout/flags";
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

  const lang=await getLocale(),localizedName=localizeDimensions(product.name,lang),localizedDescription=localizeDimensions(product.description,lang);
  return {
    title: localizedName,
    openGraph:{type:"website",title:localizedName,description:localizedDescription.replace(/\s+/g," ").slice(0,155),images:product.imageUrls.slice(0,1)},
    description:
      localizedDescription.replace(/\s+/g," ").slice(0, 155) ||
      `${product.name} — antique and vintage art at Poykee.`,
    alternates: {
      canonical: `https://poykee.com/products/${product.slug}`,
    },
  };
}

export default async function ProductPage({ params }: PageProps) {
  const t=await getT(),lang=await getLocale(),fr=lang==="fr";
  const { slug } = await params;

  const product = await getLiveProductBySlug(slug);
  if (!product) notFound();
  const { price, imageUrls: images, collection: collections } = product;
  const title=localizeDimensions(product.name,lang),size=documentedSizeCm(product.description);
  const description = localizeDimensions(product.description,lang) || t("Contact us for more information about this artwork.");
  const available = product.visible && product.inventory > 0 && price > 0;

  const schema = {"@context":"https://schema.org","@type":"Product",name:title,description,image:images,url:"https://poykee.com/products/"+encodeURIComponent(product.slug),...(product.sku?{sku:product.sku}:{}),...(available?{offers:{"@type":"Offer",priceCurrency:"USD",price:price,url:"https://poykee.com/products/"+encodeURIComponent(product.slug)}}:{})};
  return (
    <main className="min-h-screen bg-white text-neutral-950">
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,"\\u003c")}}/>
      <section className="mx-auto grid max-w-7xl min-w-0 items-start gap-6 px-4 py-6 sm:px-6 md:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {images.length ? <ArtworkPhoto key={images[0]} src={images[0]} alt={title} primary/>
            : <div className="aspect-[4/5] bg-neutral-100" />}
          {images[0]&&<a href="#in-room" className="mt-3 block border border-neutral-300 px-4 py-3 text-center text-sm font-medium">{fr?"Voir dans un intérieur":"See it in a room"} ↘</a>}
        </div>

        <div className="min-w-0 lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-start">
          {collections.length > 0 && (
            <p className="text-sm uppercase tracking-[0.3em] text-neutral-500">
              {collections.join(" • ")}
            </p>
          )}

          <h1 className="mt-4 break-words text-3xl font-light leading-tight sm:text-4xl">
            {title}
          </h1>

          {price > 0 && (
            <p className="mt-6 text-2xl">
              ${Number(price).toLocaleString()}
            </p>
          )}

          <div className="mt-8 border-y border-neutral-200 py-6">
            <p className="break-words whitespace-pre-line leading-7 text-neutral-700">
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
            className="mt-6 block w-full border border-neutral-950 px-8 py-4 text-center text-sm uppercase tracking-[0.12em] hover:bg-neutral-50"
          >
            {t("Ask about this artwork")}
          </Link>

          {product.visible && product.inventory > 0 && images.length > 0 && <div className="mt-3">
            <SelectArtwork id={product.id} />
            {negotiationEnabled()&&<Link href={"/negotiation?item="+encodeURIComponent(product.id)} className="mt-2 block min-h-11 rounded border border-[#171717] px-3 py-2.5 text-center text-sm font-medium">{t("Make an offer")}</Link>}
            <TradeSelectionLink className="mt-2 inline-flex min-h-11 items-center text-sm underline" label={t("Review artwork selection")} />
          </div>}

          {available&&<Link href={"/trade?"+new URLSearchParams({item:product.id,payment:"bank"})} className="mt-4 block border border-neutral-300 px-4 py-3 text-center text-sm">{fr?"Professionnels : demander un règlement par virement":"Trade buyers: request bank transfer"}</Link>}

          {available && catalogueCheckoutEnabled() ? (
            <Link href={"/negotiation?buy=1&item="+encodeURIComponent(product.id)} className="mt-4 block min-h-12 rounded bg-[#171717] px-5 py-3 text-center font-medium text-white">{t("Buy at listed price")}</Link>
          ) : available && !legacyCheckoutPaused() ? (
            <PayPalCheckout
              productId={product.id}
              clientId={process.env.PAYPAL_CLIENT_ID!}
            />
          ) : (
            <div className="mt-8 bg-neutral-100 px-8 py-4 text-center text-sm uppercase tracking-[0.2em]">
              {available&&legacyCheckoutPaused()?t("Contact us to arrange payment"):t("Contact us for availability")}
            </div>
          )}
        </div>
        {images.length > 0 && <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-2">
          <RoomPreview key={images[0]} src={images[0]} title={title} dimensions={size?formatSizeCm(size,lang):null} physicalSize={size}/>
          {images.length>1&&<>
          <h2 className="text-lg font-light">{t("Additional photographs")}</h2>
          {images.slice(1,10).map((image,index) => <ArtworkPhoto key={image+index} src={image} alt={title+" image "+(index+2)}/>)}
          </>}
        </div>}
      </section>
    </main>
  );
}
