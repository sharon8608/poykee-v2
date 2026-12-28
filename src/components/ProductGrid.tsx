import { getT, getLocale } from "@/lib/i18n/server";
import CatalogThumbnail from "./CatalogThumbnail";
import Link from "next/link";
import {documentedSizeCm,formatSizeCm,localizeDimensions} from "@/lib/dimensions";
import {SelectArtwork,TradeSelectionLink} from "./TradeSelection";
import type { Product } from "@/lib/products";

export default async function ProductGrid({ products }: { products: Product[] }) {
  const t=await getT(),lang=await getLocale();
  return (
    <div>
      <div className="mb-4 flex justify-end"><TradeSelectionLink label={lang==="fr"?"Voir ma sélection":"Review my selection"} className="inline-flex min-h-11 items-center rounded border border-neutral-300 px-3 text-sm font-medium"/></div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-6 md:grid-cols-3 xl:grid-cols-4">
      {products.map((product) => {const size=documentedSizeCm(product.description);return (
        <article key={product.id} className="flex min-w-0 flex-col">
        <Link href={`/products/${product.slug}`} className="group flex-1 min-w-0">
          <div className="relative aspect-[4/5] overflow-hidden bg-neutral-100 p-2 sm:p-3">
            <CatalogThumbnail key={product.imageUrls[0]||product.id} src={product.imageUrls[0]} alt={product.name}/>
          </div>

          <div className="mt-4">
            <h3 className="line-clamp-2 break-words text-sm font-medium leading-5 text-neutral-900 sm:text-base">
              {localizeDimensions(product.name,lang)}
            </h3>
            <p className="mt-2 text-sm text-neutral-500">
              {product.collection.slice(0, 2).join(" • ")}
            </p>
            {size&&<p className="mt-1 text-xs text-neutral-600">{formatSizeCm(size,lang)}</p>}
            <p className="mt-2 text-base font-medium text-neutral-950">
              {product.price > 0 ? `$${product.price.toLocaleString()}` : t("Price on request")}
            </p>
          </div>
        </Link>
        {product.visible&&product.inventory>0&&product.imageUrls.length>0&&<div className="mt-3"><SelectArtwork id={product.id}/></div>}
        </article>
      )})}
      </div>
    </div>
  );
}
