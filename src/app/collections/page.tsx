import type {Metadata} from "next";
import Link from "next/link";
import {getLocale} from "@/lib/i18n/server";
import {seoCollections} from "@/lib/seo-collections";
import {isPreview} from "@/lib/preview-safety";
export const dynamic="force-dynamic";
export async function generateMetadata():Promise<Metadata>{
 const fr=(await getLocale())==="fr";
 return {title:fr?"Collections thématiques d’art ancien":"Antique Art Collections by Subject & Medium",description:fr?"Explorez les collections de Poykee par sujet, technique ou budget.":"Explore Poykee’s antique and vintage art by subject, medium, budget or trade sourcing.",alternates:{canonical:"/collections"},robots:{index:!isPreview(),follow:true}};
}
export default async function CollectionsPage(){
 const fr=(await getLocale())==="fr";
 return <main className="mx-auto max-w-7xl px-5 py-12 sm:px-10">
  <h1 className="gallery-display text-4xl sm:text-5xl">{fr?"Découvrez nos collections":"Explore our collections"}</h1>
  <p className="mt-4 max-w-2xl text-base text-neutral-600">{fr?"Parcourez l’art ancien et vintage par sujet, technique, budget ou recherche professionnelle.":"Browse antique and vintage artwork by subject, medium, budget or professional sourcing."}</p>
  <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{seoCollections.map(c=>{const copy=c[fr?"fr":"en"];return <Link key={c.slug} href={"/collections/"+c.slug} className="group border border-neutral-200 bg-[#faf8f4] p-6 transition hover:border-neutral-700"><h2 className="text-xl font-medium group-hover:underline">{copy.title}</h2><p className="mt-3 text-sm leading-6 text-neutral-600">{copy.description}</p><span className="mt-4 inline-block text-sm font-medium text-[#78383f]">{fr?"Explorer":"Explore"} →</span></Link>;})}</div>
 </main>;
}
