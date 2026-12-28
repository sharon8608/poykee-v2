import Link from "next/link";
import type {Metadata} from "next";
import {adminAlertOverview} from "@/lib/alerts/store";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Alertes e-mail — Poykee",robots:{index:false,follow:false}};
export default async function Alerts(){
 const d=await adminAlertOverview();
 return <main className="mx-auto max-w-4xl px-4 py-8"><Link href="/poykee-admin" className="underline text-sm">← Administration</Link><h1 className="mt-4 text-3xl font-light">Alertes e-mail</h1><p className="mt-3 text-sm">Récapitulatif hebdomadaire des nouvelles correspondances, uniquement pour les comptes professionnels ayant accepté les alertes. Les anciens clients importés ne sont jamais abonnés automatiquement.</p><ul className="mt-6 space-y-3">{Object.entries(d.r).map(([key,ok])=><li key={key} className="rounded border p-3">{ok?"✓":"○"} {({enabled:"Envoi activé",sender:"Configuration expéditeur",secret:"Authentification du cron",stock:"Stock vérifié",trade:"Portail professionnel",production:"Environnement production"} as Record<string,string>)[key]||key}</li>)}</ul><p className="mt-5">Abonnés volontaires : {d.subscribers??"indisponible"}</p><h2 className="mt-6 text-xl">Dernières tentatives</h2><ul className="mt-3 text-sm space-y-2">{d.deliveries?.map((r,i)=><li key={i}>{r.created_at} · {r.status}</li>)||<li>Journal indisponible</li>}</ul></main>;
}
