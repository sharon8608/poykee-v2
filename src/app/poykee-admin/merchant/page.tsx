import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {merchantOverview,approveMerchant} from "@/lib/merchant/store";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Préparation Google Shopping",robots:{index:false,follow:false}};
async function approve(form:FormData){
 "use server";
 const ok=await approveMerchant({id:String(form.get("id")||""),condition:String(form.get("condition")||""),noIdentifiers:form.get("identifiers")==="on",imagesReviewed:form.get("images")==="on",dataReviewed:form.get("data")==="on"});
 redirect("/poykee-admin/merchant?result="+(ok?"ok":"blocked"));
}
export default async function MerchantPage({searchParams}:{searchParams:Promise<{q?:string;result?:string}>}){
 const d=await merchantOverview(),params=await searchParams,q=typeof params.q==="string"?params.q.trim().toLowerCase().slice(0,100):"";
 const canReview=d.r.verified&&d.r.checkout&&d.r.policies&&d.reviewed!==null&&d.verified!==null;
 const candidates=(canReview?d.verified||[]:d.candidates).filter(p=>!q||[p.name,p.sku,p.id].join(" ").toLowerCase().includes(q)).slice(0,30);
 return <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8"><Link href="/poykee-admin" className="text-sm underline">← Administration</Link><h1 className="mt-4 text-4xl">Google Shopping — préparation</h1><p className="mt-3 text-sm text-neutral-600">Aucune transmission à Google depuis cet écran. Seules les œuvres vérifiées individuellement et effectivement achetables pourront intégrer le flux.</p>
 <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Catalogue publié",d.catalog?.length??"Indisponible"],["Fiches candidates",d.candidates.length],["Stock vérifié éligible",d.r.verified?(d.verified?.length??"Indisponible"):"Pilote désactivé"],["Approuvées pour le flux",d.ready.length]].map(([title,value])=><div className="rounded border p-4" key={title}><p className="text-xs text-neutral-600">{title}</p><p className="mt-2 text-xl font-medium">{value}</p></div>)}</div>
 <ul className="mt-6 space-y-2 text-sm">{[["Registre vérifié activé",d.r.verified],["Paiement et réservation centralisés actifs",d.r.checkout],["Livraison et retours validés dans Merchant Center",d.r.policies],["Structure des approbations disponible",d.reviewed!==null],["Flux public activé",d.r.feed]].map(([label,ok])=><li key={String(label)} className="flex items-center gap-2"><span className={ok?"text-green-700":"text-neutral-500"}>{ok?"✓":"○"}</span>{label}</li>)}</ul>
 <p className="mt-4 text-sm text-neutral-600">Le flux reste bloqué si un prérequis manque. Les changements de prix, titre, description ou photos annulent l’approbation précédente.</p>
 <div className="mt-4 flex flex-wrap gap-4 text-sm"><Link href="/poykee-admin/inventory" className="underline">Registre physique et import Mac</Link><Link href="/sitemap.xml" className="underline">Sitemap avec images</Link>{d.r.feed&&d.r.verified&&d.r.checkout&&d.r.policies&&d.reviewed!==null&&<Link href="/merchant-feed.xml" className="underline">Flux XML Merchant</Link>}</div>
 {params.result&&<p role="status" className="mt-4 border p-3">{params.result==="ok"?"Approbation enregistrée.":"Approbation bloquée : vérifiez les prérequis."}</p>}
 <form action="/poykee-admin/merchant" method="get" className="mt-7 flex gap-2"><input name="q" defaultValue={q} aria-label="Rechercher une œuvre" className="min-w-0 flex-1 border px-3 py-2" placeholder="Titre ou référence"/><button className="btn btn-primary">Rechercher</button></form>
 <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{candidates.map(p=><article key={p.id} className="rounded border p-4"><Link className="font-medium underline" href={"/products/"+encodeURIComponent(p.slug)}>{p.name}</Link><p className="mt-1 text-sm">{p.price.toFixed(2)} USD · {p.sku||p.id}</p>{d.ready.some(x=>x.product.id===p.id)?<p className="mt-3 text-sm text-green-700">Approuvée</p>:canReview&&<form action={approve} className="mt-3 space-y-2 text-xs"><input type="hidden" name="id" value={p.id}/><label>État <select name="condition" required className="border p-1"><option value="">À confirmer</option><option value="used">Occasion</option><option value="new">Neuf</option><option value="refurbished">Reconditionné</option></select></label><label className="block"><input name="identifiers" type="checkbox" required/> Aucun identifiant commercial standard attribué</label><label className="block"><input name="images" type="checkbox" required/> Image originale accessible et conforme</label><label className="block"><input name="data" type="checkbox" required/> Informations et achat vérifiés</label><button className="btn btn-secondary min-h-11">Approuver cette œuvre</button></form>}</article>)}</div>
 </main>;
}
