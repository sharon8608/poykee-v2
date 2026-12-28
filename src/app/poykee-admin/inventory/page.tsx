import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/server";
import {inventoryBaseline,inventoryWriteEnabled} from "@/lib/inventory/store";
import {buildMatrix} from "@/lib/inventory/mac-register";
import MacInventory from "@/components/MacInventory";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Registre physique | Poykee",robots:{index:false,follow:false}};
export default async function InventoryPage(){
  await requireAdmin();
  const data=await inventoryBaseline().catch(()=>null);
  return <main className="min-h-screen bg-neutral-50 px-4 py-8 text-neutral-950 sm:px-6"><div className="mx-auto max-w-7xl min-w-0">
    <div className="flex flex-wrap gap-4 text-sm"><Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin">← Administration</Link><Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin/inventory/register">Consulter le registre</Link><Link className="inline-flex min-h-11 items-center underline" href="/poykee-admin/listings">Gestion multicanal</Link><Link href="/poykee-admin/payments" className="inline-flex min-h-11 items-center underline">Paiements</Link></div>
    <h1 className="mt-2 text-3xl sm:text-4xl">Registre physique & canaux</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-600">Une œuvre, une référence permanente. Importer les rapprochements déjà établis sur le Mac, sans comparer de nouvelles photos. Les données de vente et la disponibilité physique restent distinctes.</p>
    {data?<MacInventory initialMatrix={buildMatrix(data.baseline)} schemaReady={data.schemaReady} writesEnabled={data.schemaReady&&inventoryWriteEnabled()}/>:<p role="alert" className="mt-6 border border-red-200 bg-white p-5">Lecture complète impossible. Aucun résultat partiel ni écriture.</p>}
  </div></main>;
}
