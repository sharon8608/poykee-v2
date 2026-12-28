import type {Metadata} from "next";
import Link from "next/link";
import {getActor} from "@/lib/auth/server";
import {getLocale,getT} from "@/lib/i18n/server";
import {verifiedStockEnabled} from "@/lib/concierge/stock-store";
import {assistantAiConfigured} from "@/lib/concierge/ai-rephrase";
import {conversationInventory} from "@/lib/concierge/conversation-store";
import {converse,MAX_MESSAGE} from "@/lib/concierge/conversation";
import {negotiationWritesEnabled} from "@/lib/concierge/negotiation-flags";
import ArtConversation from "@/components/ArtConversation";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{q?:string|string[]}>}):Promise<Metadata>{
  return {title:"Personal Art Finder",description:"Describe the antique or vintage artwork you want. Search by subject, medium and budget with the Poykee art concierge.",alternates:{canonical:"/assistant"},robots:{index:!(await searchParams).q,follow:true}};
}
export default async function AssistantPage({searchParams}:{searchParams:Promise<{q?:string|string[]}>}){
  const locale=await getLocale(),fr=locale==="fr",t=await getT();
  const ai=assistantAiConfigured()&&(await getActor())?.role==="admin";
  const q=(await searchParams).q;
  const query=typeof q==="string"?q.trim().slice(0,MAX_MESSAGE):"";
  const inventory=query?await conversationInventory().catch(()=>null):null;
  const reply=query?converse({messages:[query],focusId:null,products:inventory?.products??null,facts:inventory?.facts??[],lang:locale,verified:inventory?.verified===true,negotiationEnabled:negotiationWritesEnabled()}):null;
  if(reply?.kind==="clarify")reply.text=t(reply.text);
  return <main className="min-h-screen bg-[#faf9f8] px-4 py-8 sm:px-6 md:py-12 text-neutral-950"><div className="mx-auto max-w-5xl">
    <Link className="inline-flex min-h-11 items-center text-sm underline" href="/find">← {fr?"Recherche par filtres":"Search with filters"}</Link>
    <h1 className="mt-3 text-4xl font-light tracking-tight sm:text-5xl">{fr?"Votre marchand d’art personnel":"Your personal art concierge"}</h1>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">{fr?"Décrivez ce que vous recherchez. Affinez votre sélection, demandez les dimensions ou préparez une demande de devis.":"Describe what you are looking for. Refine your selection, ask for dimensions or request a quote."}</p>
    <Link href="/assistant/selection" className="my-5 inline-flex min-h-11 items-center rounded border border-neutral-300 bg-white px-4 text-sm font-medium">{fr?"Composer une sélection selon mon budget total":"Build a selection within my total budget"} →</Link>
    <ArtConversation locale={locale} ready={query?inventory?.verified===true:verifiedStockEnabled()} ai={ai} initial={reply?{user:query,reply}:undefined}/>
  </div></main>;
}
