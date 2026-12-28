import { getT, getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import Image from "next/image";

export default async function SiteFooter() {
  const t=await getT(),fr=(await getLocale())==="fr";
  return (
    <footer className="mt-auto border-t border-neutral-200 bg-neutral-50">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:gap-8 lg:grid-cols-4">
        <div className="col-span-2 lg:col-span-1">
          <Link href="/" aria-label="Poykee"><Image src="/poykee-logo.webp" width={130} height={50} alt="Poykee" unoptimized /></Link>
          <p className="mt-4 max-w-xs text-sm leading-6 text-neutral-600">
            {t("Curated antique, vintage and original artworks for collectors worldwide.")}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">
            {t("Collection")}
          </p>
          <div className="mt-4 flex flex-col gap-2 text-sm">
            <Link href="/products?category=paintings">{t("Paintings")}</Link>
            <Link href="/products?category=drawings">{t("Drawings")}</Link>
            <Link href="/products?category=prints">{t("Prints")}</Link>
            <Link href="/products?category=photography">{t("Photography")}</Link>
            <Link href="/collections">{fr?"Collections thématiques":"Shop by subject"}</Link>
            <Link href="/products">{t("All Works")}</Link>
          </div>
        </div>

        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">
            {t("Information")}
          </p>
          <div className="mt-4 flex flex-col gap-2 text-sm">
            <Link href="/find">{t("Find artwork")}</Link>
            <Link href="/trade">{t("Trade enquiries")}</Link>
            <Link href="/about">{t("About Poykee")}</Link>
            <Link href="/contact">{t("Contact")}</Link>
            <Link href="/shipping">{t("Shipping & Returns")}</Link>
          </div>
        </div>

        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">
            {t("Follow & Shop")}
          </p>

          <div className="mt-4 flex flex-col gap-2 text-sm">
            <a
              href="https://www.instagram.com/poykee_antiques/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram
            </a>

            <a
              href="https://www.ebay.com/str/oldmasterart"
              target="_blank"
              rel="noopener noreferrer"
            >
              eBay
            </a>

            <a
              href="https://www.etsy.com/shop/Poykee"
              target="_blank"
              rel="noopener noreferrer"
            >
              Etsy
            </a>
          </div>
        </div>
      </div>

      <nav aria-label={fr?"Collections thématiques":"Thematic collections"} className="mx-auto flex max-w-7xl flex-wrap gap-x-5 gap-y-3 border-t border-neutral-200 px-4 py-5 text-xs text-neutral-600 sm:px-6">
        <Link href="/collections/antique-landscape-paintings">{fr?"Paysages anciens":"Antique landscapes"}</Link>
        <Link href="/collections/antique-religious-art">{fr?"Art religieux":"Religious art"}</Link>
        <Link href="/collections/antique-etchings-engravings">{fr?"Gravures anciennes":"Antique engravings"}</Link>
        <Link href="/collections/french-landscapes-and-village-scenes">{fr?"Paysages français":"French landscapes"}</Link>
        <Link href="/collections/antique-art-under-400">{fr?"Art à moins de 400 USD":"Art under $400"}</Link>
        <Link href="/collections/art-for-interior-designers-and-dealers">{fr?"Décorateurs et marchands":"Designers & dealers"}</Link>
        <Link href="/collections" className="font-medium underline">{fr?"Toutes les collections":"All thematic collections"} →</Link>
      </nav>
      <div className="border-t border-neutral-200 px-6 py-5 text-center text-xs text-neutral-500">
        © {new Date().getFullYear()} Poykee. {t("All rights reserved.")}
      </div>
    </footer>
  );
}
