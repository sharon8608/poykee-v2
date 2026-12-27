import { getT } from "@/lib/i18n/server";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/products";

export default async function ProductGrid({ products }: { products: Product[] }) {
  const t=await getT();
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-6 md:grid-cols-3 xl:grid-cols-4">
      {products.map((product) => (
        <Link key={product.id} href={`/products/${product.slug}`} className="group min-w-0">
          <div className="aspect-[4/5] overflow-hidden bg-neutral-100 p-2 sm:p-3">
            {product.imageUrls[0] ? (
              <Image
                src={product.imageUrls[0]}
                alt={product.name}
                width={700}
                height={900}
                sizes="(max-width: 767px) 45vw, (max-width: 1279px) 30vw, 25vw"
                className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-neutral-400">
                {t("No image")}
              </div>
            )}
          </div>

          <div className="mt-4">
            <h3 className="line-clamp-2 break-words text-sm font-medium leading-5 text-neutral-900 sm:text-base">
              {product.name}
            </h3>
            <p className="mt-2 text-sm text-neutral-500">
              {product.collection.slice(0, 2).join(" • ")}
            </p>
            <p className="mt-2 text-base font-medium text-neutral-950">
              {product.price > 0 ? `$${product.price.toLocaleString()}` : t("Price on request")}
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}
