import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getLiveProducts} from "@/lib/catalog";
import {collectionBySlug,selectCollection} from "@/lib/seo-collections";
import {getLocale} from "@/lib/i18n/server";
import {isPreview} from "@/lib/preview-safety";
import ProductGrid from "@/components/ProductGrid";

export const dynamic="force-dynamic";
const PAGE_SIZE=24;
type Props={params:Promise<{slug:string}>;searchParams:Promise<{page?:string|string[]}>};
function pageNumber(value:unknown){return typeof value==="string"&&/^[1-9]\d{0,3}$/.test(value)?Number(value):1;}
export async function generateMetadata({params,searchParams}:Props):Promise<Metadata>{
 const page=pageNumber((await searchParams).page),collection=collectionBySlug((await params).slug);
 if(!collection)return {title:"Collection not found",robots:{index:false,follow:false}};
 const copy=collection[(await getLocale())==="fr"?"fr":"en"];
 const path="/collections/"+collection.slug+(page>1?"?page="+page:"");
 return {title:copy.title+(page>1?" – "+page:""),description:copy.description,alternates:{canonical:path},robots:{index:!isPreview(),follow:true},openGraph:{title:copy.title,description:copy.description,url:path,type:"website"}};
}
export default async function CollectionPage({params,searchParams}:Props){
 const collection=collectionBySlug((await params).slug);if(!collection)notFound();
 const locale=await getLocale(),fr=locale==="fr",t=(en:string,french:string)=>fr?french:en,copy=collection[fr?"fr":"en"];
 const source=await getLiveProducts().catch(()=>null);
 const works=source?selectCollection(source,collection.kind):[];
 const count=Math.max(1,Math.ceil(works.length/PAGE_SIZE)),page=pageNumber((await searchParams).page);
 if(source&&page>count)notFound();
 const href=(n:number)=>"/collections/"+collection.slug+(n>1?"?page="+n:"");
 const list=works.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
 const structured={"@context":"https://schema.org","@type":"CollectionPage",name:copy.title,description:copy.description,url:"https://poykee.com"+href(page),mainEntity:{"@type":"ItemList",numberOfItems:list.length,itemListElement:list.map((p,i)=>({"@type":"ListItem",position:i+1,url:"https://poykee.com/products/"+encodeURIComponent(p.slug)}))}};
 return <main className="min-h-screen bg-white text-neutral-950">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structured).replace(/</g,"\\u003c")}}/>
  <section className="border-b border-neutral-200 bg-[#f7f4ef]">
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-10 lg:py-14">
      <nav className="mb-5 flex flex-wrap gap-2 text-xs text-neutral-600" aria-label={t("Breadcrumb","Fil d’Ariane")}><Link href="/">{t("Home","Accueil")}</Link><span>/</span><Link href="/collections">{t("Collections","Collections")}</Link></nav>
      <h1 className="max-w-4xl text-4xl leading-tight tracking-tight sm:text-5xl lg:text-6xl">{copy.title}</h1>
      <p className="mt-5 max-w-3xl text-base leading-7 text-neutral-700">{copy.description}</p>
      <div className="mt-6 flex flex-wrap gap-3"><Link href={collection.kind==="trade"?"/trade":"/assistant"} className="btn gallery-action min-h-12 px-5">{collection.kind==="trade"?t("Request a trade quote","Demander un devis professionnel"):t("Ask the art finder","Demander à l’assistant")} →</Link><Link href="/products" className="btn btn-secondary min-h-12">{t("Browse all artworks","Voir toutes les œuvres")}</Link></div>
    </div>
  </section>
  <section className="mx-auto max-w-7xl px-5 py-9 sm:px-10">
   {!source?<p role="status" className="py-10 text-neutral-600">{t("The catalogue is temporarily unavailable. Please try again shortly.","Le catalogue est temporairement indisponible. Réessayez dans quelques instants.")}</p>:<>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-3"><h2 className="text-2xl font-light sm:text-3xl">{t("Explore the selection","Explorer la sélection")}</h2><p className="text-sm text-neutral-600">{works.length} {t("listed works","œuvres au catalogue")}</p></div>
    {list.length?<ProductGrid products={list}/>:<p className="py-8">{t("No matching works are currently listed. Ask Poykee for help finding one.","Aucune œuvre correspondante actuellement au catalogue. Demandez une recherche à Poykee.")}</p>}
    {count>1&&<nav aria-label={t("Collection pages","Pages de la collection")} className="mt-8 flex items-center justify-center gap-4">{page>1?<Link href={href(page-1)} className="btn btn-secondary">{t("Previous","Précédent")}</Link>:null}<span className="text-sm">{page} / {count}</span>{page<count?<Link className="btn btn-secondary" href={href(page+1)}>{t("Next","Suivant")}</Link>:null}</nav>}
   </>}
   <p className="mt-5 text-xs leading-5 text-neutral-600">{t("Catalogue prices are in USD before shipping. Physical availability and details are subject to confirmation.","Prix catalogue en USD, hors livraison. La disponibilité physique et les informations sont à confirmer.")}</p>
  </section>
  <section className="border-t border-neutral-200 bg-[#faf8f4]"><div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-10 md:grid-cols-[1.2fr_.8fr]">
    <div><h2 className="text-2xl tracking-tight">{t("Choosing your artwork","Bien choisir votre œuvre")}</h2><p className="mt-3 text-sm leading-7 text-neutral-700">{copy.guide}</p><Link className="mt-4 inline-block text-sm underline underline-offset-4" href="/shipping">{t("Shipping & condition information","Livraison et informations sur l’état")} →</Link></div>
    <div><h2 className="text-2xl tracking-tight">{t("Related collections","Collections associées")}</h2><div className="mt-3 grid gap-3">{collection.related.map(slug=>{const c=collectionBySlug(slug);return c?<Link key={slug} className="text-sm underline underline-offset-4" href={"/collections/"+slug}>{c[fr?"fr":"en"].title} →</Link>:null;})}</div><Link className="mt-5 inline-block text-sm font-medium underline" href="/collections">{t("All thematic collections","Toutes les collections thématiques")}</Link></div>
  </div></section>
 </main>;
}
