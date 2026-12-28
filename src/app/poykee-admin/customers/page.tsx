import Link from "next/link";
import type {Metadata} from "next";
import {listCustomers} from "@/lib/customers/store";
import {purchaseCriteria} from "@/lib/customers/recommend";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Clientèle — Poykee",robots:{index:false,follow:false}};
export default async function Customers({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}){
 const rows=await listCustomers(),params=await searchParams;
 const q=typeof params.q==="string"?params.q.trim().toLowerCase().slice(0,100):"";
 const all=rows||[],filtered=all.filter(c=>!q||[c.first_name,c.last_name,c.email,c.country,...c.purchase_hints].join(" ").toLowerCase().includes(q));
 const page=Math.max(1,Math.min(Math.ceil(filtered.length/40)||1,Number.parseInt(params.page||"1",10)||1));
 return <main className="mx-auto max-w-6xl px-4 py-8"><Link href="/poykee-admin" className="underline text-sm">← Administration</Link><h1 className="mt-4 text-3xl font-light">Clientèle et sélections privées</h1><p className="mt-3 text-sm text-neutral-600">Historique d’achats importé à titre de préférence possible, pas d’autorisation commerciale. Aucun message envoyé. Vérifiez les rapprochements, disponibilités et prix avant toute proposition.</p>
 {!rows?<p className="mt-6 border rounded p-4">Registre privé indisponible.</p>:<><div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Contacts uniques",all.length],["Lignes regroupées",all.reduce((s,c)=>s+c.source_rows,0)],["Goûts exploitables",all.filter(c=>c.purchase_hints.some(h=>purchaseCriteria(h).length)).length],["Consentement non établi",all.filter(c=>c.consent_status!=="opted_in").length]].map(([label,count])=><div key={label} className="rounded border bg-white p-4"><p className="text-sm text-neutral-500">{label}</p><p className="mt-2 text-2xl">{count}</p></div>)}</div>
 <form method="get" className="mt-5 flex gap-2"><input aria-label="Recherche client" name="q" defaultValue={q} className="min-w-0 flex-1 border rounded px-3 py-2" placeholder="Nom, pays, e-mail, type d’œuvre"/><button className="btn btn-primary">Rechercher</button></form>
 <div className="mt-4 space-y-2">{filtered.slice((page-1)*40,page*40).map(c=><article key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded border p-4"><div className="min-w-0"><p className="font-medium break-words">{[c.first_name,c.last_name].filter(Boolean).join(" ")||"Nom à vérifier"} · {c.country||"Pays inconnu"}</p><p className="text-sm break-all text-neutral-600">{c.email}</p><p className="text-xs mt-2 break-words">{c.purchase_hints.slice(0,4).join(" · ")||"Aucune préférence exploitable"}</p>{c.needs_review&&<p className="text-xs text-amber-800">Identité ou pays à vérifier</p>}</div><Link href={"/poykee-admin/customers/"+c.id} className="btn btn-secondary">Sélection suggérée</Link></article>)}</div>
 <nav className="mt-4 flex items-center gap-4 text-sm">{page>1&&<Link href={"?"+new URLSearchParams({q,page:String(page-1)})} className="underline">Précédent</Link>}<span>Page {page} / {Math.max(1,Math.ceil(filtered.length/40))}</span>{page*40<filtered.length&&<Link href={"?"+new URLSearchParams({q,page:String(page+1)})} className="underline">Suivant</Link>}</nav></>}
 </main>;
}
