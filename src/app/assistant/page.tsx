import type {Metadata} from "next";
import Link from "next/link";
import {getActor} from "@/lib/auth/server";
import {getLocale} from "@/lib/i18n/server";
import {verifiedStockEnabled} from "@/lib/concierge/stock-store";
import {assistantAiConfigured} from "@/lib/concierge/ai-rephrase";
import ArtConversation from "@/components/ArtConversation";
export const metadata:Metadata={title:"Poykee · Art concierge",robots:{index:false,follow:true}};
export const dynamic="force-dynamic";
export default async function AssistantPage(){
  const locale=await getLocale(),fr=locale==="fr";
  const ai=assistantAiConfigured()&&(await getActor())?.role==="admin";
  return <main className="min-h-screen bg-[#faf9f8] px-4 py-8 sm:px-6 md:py-12 text-neutral-950"><div className="mx-auto max-w-5xl">
    <Link className="inline-flex min-h-11 items-center text-sm underline" href="/find">← {fr?"Recherche par filtres":"Search with filters"}</Link>
    <h1 className="mt-3 text-4xl font-light tracking-tight sm:text-5xl">{fr?"Votre marchand d’art personnel":"Your personal art concierge"}</h1>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">{fr?"Décrivez ce que vous recherchez. Affinez votre sélection, demandez les dimensions ou préparez une offre.":"Describe what you are looking for. Refine your selection, ask for dimensions or prepare an offer."}</p>
    <ArtConversation locale={locale} ready={verifiedStockEnabled()} ai={ai}/>
  </div></main>;
}
