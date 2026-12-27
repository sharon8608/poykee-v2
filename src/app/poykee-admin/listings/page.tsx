import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/server";
import {getMarketplaceWorkbench} from "@/lib/marketplaces/workbench-store";
import MarketplaceWorkbench from "@/components/MarketplaceWorkbench";

export const metadata:Metadata={title:"Gestion multicanal | Poykee",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
export default async function ListingsPage(){
  await requireAdmin();
  const data=await getMarketplaceWorkbench().catch(()=>null);
  return <main className="min-h-screen bg-neutral-50 px-4 py-7 text-neutral-950 sm:px-6 md:py-10">
    <div className="mx-auto max-w-7xl min-w-0">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm"><Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin">← Administration</Link><Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin/integrations">Intégrations</Link><Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin/inventory">Registre physique Mac</Link></div>
      <h1 className="mt-2 text-3xl sm:text-4xl">Gestion multicanal</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-600">Réunir Poykee, eBay et Etsy autour d’une même fiche. Les rapprochements et publications préparés ici restent des brouillons : aucune annonce ou disponibilité n’est modifiée.</p>
      {data?<MarketplaceWorkbench {...data}/>:<section role="alert" className="mt-6 border border-red-200 bg-white p-5 text-sm">Le catalogue ou les annonces n’ont pas pu être lus intégralement. Aucun rapprochement partiel n’est affiché. Réessaie après vérification de la base.</section>}
    </div>
  </main>;
}
