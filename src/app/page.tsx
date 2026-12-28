import Link from "next/link";
import CatalogThumbnail from "@/components/CatalogThumbnail";
import CatalogSearch from "@/components/CatalogSearch";
import { getLiveProducts } from "@/lib/catalog";
import { weeklySelection } from "@/lib/weekly-selection";
import {documentedSizeCm,formatSizeCm,localizeDimensions} from "@/lib/dimensions";
import { getLocale } from "@/lib/i18n/server";
export const dynamic = "force-dynamic";
export default async function Home() {
  const lang=await getLocale(),fr=lang==="fr";
  const t=(en:string,french:string)=>fr?french:en;
  const all=await getLiveProducts().catch(()=>null);
  const works=all?weeklySelection(all):[];
  const suggestions=fr?["Peintures religieuses moins de 400 USD","Peintures de paysages","Dessins de nus"]:["Religious paintings under $400","Landscape paintings","Nude drawings"];
  return <main className="min-h-screen bg-white text-neutral-950">
    <section className="gallery-hero">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-10 md:py-16 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:py-20">
        <div>
          <p className="gallery-eyebrow">{t("Original antique & vintage art","Art ancien & vintage original")}</p>
          <h1 className="gallery-display mt-5">{t("Find art you’ll live with.","Trouvez l’œuvre qui vous ressemble.")}</h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-neutral-600">{t("Discover original paintings, drawings and prints selected for collectors, designers and art dealers.","Découvrez des peintures, dessins et estampes originales sélectionnés pour collectionneurs, décorateurs et marchands.")}</p>
          <Link href="/products" className="mt-7 inline-flex items-center gap-3 border-b border-neutral-950 pb-1 text-sm font-semibold">{t("Explore the collection","Explorer la collection")} <span aria-hidden>↗</span></Link>
        </div>
        <div className="gallery-concierge min-w-0">
          <div className="flex items-center gap-3"><span className="gallery-concierge-mark" aria-hidden>✧</span><span className="text-xs font-semibold uppercase tracking-[.16em]">{t("Your personal art finder","Votre assistant de recherche")}</span></div>
          <h2 className="mt-5 text-2xl font-medium tracking-tight sm:text-3xl">{t("Tell us what you’re looking for.","Dites-nous ce que vous recherchez.")}</h2>
          <p className="mt-3 text-sm leading-6 text-neutral-600">{t("Describe a subject, a style, a size or a budget. Our concierge searches the Poykee catalogue and helps you refine your selection.","Décrivez un sujet, un style, une taille ou un budget. Notre assistant explore le catalogue Poykee et vous aide à affiner votre sélection.")}</p>
          <form action="/assistant" method="get" className="mt-5 grid gap-2">
            <label className="sr-only" htmlFor="home-art-query">{t("Describe your ideal artwork","Décrivez votre œuvre idéale")}</label>
            <input id="home-art-query" name="q" required maxLength={240} className="w-full min-w-0 border border-neutral-300 bg-white p-3 text-base" placeholder={t("e.g. A religious painting under $400","Ex. Une peinture religieuse à moins de 400 USD")}/>
            <button type="submit" className="gallery-action min-h-12 px-5 text-sm font-semibold">{t("Find my artwork","Trouver mon œuvre")} <span aria-hidden className="ml-2">→</span></button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2">{suggestions.map(q=><Link key={q} href={"/assistant?"+new URLSearchParams({q})} className="rounded-full border border-neutral-300 px-3 py-2 text-xs hover:border-[#78383f]">{q}</Link>)}</div>
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-5 py-7 sm:px-10"><CatalogSearch /></section>
    <section className="mx-auto max-w-7xl px-5 pb-12 sm:px-10 lg:pb-20">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-t border-neutral-200 pt-8">
        <div><p className="gallery-eyebrow">{t("A new selection each week","Une nouvelle sélection chaque semaine")}</p><h2 className="mt-3 text-3xl tracking-tight sm:text-4xl">{t("The weekly edit","La sélection de la semaine")}</h2></div>
        <Link href="/products" className="text-sm font-medium underline underline-offset-4">{t("View all works","Voir toutes les œuvres")} →</Link>
      </div>
      {all?<div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-8 md:grid-cols-3">{works.map(({product:p,en,fr:labelFr})=>{const size=documentedSizeCm(p.description);return <article key={p.id} className="min-w-0">
        <Link href={"/products/"+encodeURIComponent(p.slug)} className="group block"><div className="relative aspect-[5/4] overflow-hidden bg-[#f3f1ed] p-3 sm:p-5"><CatalogThumbnail key={p.imageUrls[0]} src={p.imageUrls[0]} alt={p.name}/></div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[.12em] text-[#78383f]">{fr?labelFr:en}</p><h3 className="mt-2 line-clamp-2 text-sm font-medium leading-6 sm:text-base">{localizeDimensions(p.name,lang)}</h3>{size&&<p className="mt-1 text-xs text-neutral-500">{formatSizeCm(size,lang)}</p>}<p className="mt-1 text-sm">{new Intl.NumberFormat(fr?"fr-FR":"en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(p.price)}</p></Link>
        <Link href={"/products/"+encodeURIComponent(p.slug)+"#in-room"} className="mt-2 inline-flex min-h-11 items-center text-xs underline underline-offset-4">{t("Preview in a room","Voir dans un intérieur")} ↗</Link>
      </article>})}</div>:<p className="py-8 text-neutral-500">{t("The collection is temporarily unavailable. Please try again shortly.","La collection est temporairement indisponible. Réessayez dans quelques instants.")}</p>}
    </section>
    <section className="mx-auto max-w-7xl px-5 pb-8 sm:px-10"><Link href="/collections" className="text-sm font-medium underline underline-offset-4">{t("Explore all thematic collections","Explorer toutes les collections thématiques")} →</Link></section>
    <section className="gallery-services"><div className="mx-auto grid max-w-7xl gap-8 px-5 py-9 sm:px-10 md:grid-cols-2">
      <div><h2 className="text-2xl tracking-tight">{t("Imagine it in your home.","Imaginez-la chez vous.")}</h2><p className="mt-2 text-sm leading-6 text-neutral-600">{t("Try a realistic sample interior, upload your own room photograph or take a picture on your phone.","Essayez un intérieur de démonstration réaliste, choisissez votre photo d’intérieur ou prenez-la directement avec votre téléphone.")}</p>{works[0]&&<Link className="mt-3 inline-flex min-h-11 items-center underline underline-offset-4 text-sm" href={"/products/"+encodeURIComponent(works[0].product.slug)+"#in-room"}>{t("Try the room preview","Essayer la mise en situation")} →</Link>}</div>
      <div><h2 className="text-2xl tracking-tight">{t("Sourcing for your business?","Vous achetez pour votre activité ?")}</h2><p className="mt-2 text-sm leading-6 text-neutral-600">{t("Build a selection for your shop, gallery or interiors and request professional terms.","Constituez une sélection pour votre boutique, galerie ou projets et demandez nos conditions professionnelles.")}</p><Link href="/trade" className="mt-3 inline-flex min-h-11 items-center underline underline-offset-4 text-sm">{t("Trade enquiries","Espace professionnels")} →</Link></div>
    </div></section>
  </main>;
}
