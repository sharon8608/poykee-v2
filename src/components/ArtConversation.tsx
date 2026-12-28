"use client";
import {useState,useRef} from "react";
import Image from "next/image";
import Link from "next/link";
import {MAX_MESSAGE,MAX_TURNS,type Turn,type Lang} from "@/lib/concierge/conversation";
import {SelectArtwork,TradeSelectionLink} from "@/components/TradeSelection";
type Entry={user:string;reply:Turn|null};
export default function ArtConversation({locale,ready,ai,initial}:{locale:Lang;ready:boolean;ai:boolean;initial?:Entry}){
  const fr=locale==="fr",t=(en:string,frText:string)=>fr?frText:en;
  const [entries,setEntries]=useState<Entry[]>(()=>initial?[initial]:[]),[input,setInput]=useState(""),[focus,setFocus]=useState<string|null>(null),[chosenTitle,setChosenTitle]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[aiConsent,setAiConsent]=useState(false);
  const section=useRef<HTMLDivElement>(null);
  const full=entries.length>=MAX_TURNS;
  function reset(){setEntries([]);setFocus(null);setChosenTitle("");setInput("");setError("");}
  async function send(value:string,useNewSearch=false){
    const clean=value.trim().slice(0,MAX_MESSAGE);if(!clean||busy||(!useNewSearch&&full))return;
    const next=[...(useNewSearch?[]:entries),{user:clean,reply:null}];setEntries(next);setInput("");setBusy(true);setError("");
    if(useNewSearch){setFocus(null);setChosenTitle("");}
    try{
      const response=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:next.map(e=>e.user),focusId:useNewSearch?null:focus,ai:ai&&aiConsent})});
      if(!response.ok)throw Error();
      const reply=await response.json() as Turn;
      setEntries([...next.slice(0,-1),{user:clean,reply}]);
      requestAnimationFrame(()=>section.current?.scrollIntoView({behavior:"smooth",block:"end"}));
    }catch{setEntries(next.slice(0,-1));setInput(clean);setError(t("The concierge is unavailable. Please try again.","L’assistant est indisponible. Veuillez réessayer."));}finally{setBusy(false);}
  }
  const suggestions=fr?["Peintures religieuses moins de 400 USD","Dessins de nus","Portraits jusqu’à 250 USD"]:["Religious paintings under $400","Nude drawings","Portraits up to $250"];
  const fmt=new Intl.NumberFormat(fr?"fr-FR":"en-US",{style:"currency",currency:"USD"});
  return <section className="mt-6 rounded-xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 sm:px-6"><div className="flex items-center gap-3"><span className="h-2.5 w-2.5 rounded-full bg-[#783b46]"/><span className="font-medium">Poykee</span></div><button type="button" disabled={busy} className="min-h-11 text-sm underline" onClick={reset}>{t("New conversation","Nouvelle conversation")}</button></div>
    {!ready&&<p className="border-b border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700 sm:px-6">{t("Explore the published catalogue. Poykee will confirm physical availability and any special price before purchase.","Explorez le catalogue publié. Poykee confirme la disponibilité physique et tout tarif spécial avant l’achat.")}</p>}
    <div className="space-y-5 px-4 py-5 sm:px-6">
      <div className="max-w-xl rounded-xl rounded-tl-none bg-[#f4f1f0] p-4 text-sm leading-6">{t("Hello! What sort of artwork are you looking for? Tell me a subject, technique, artist or maximum budget.","Bonjour ! Quel type d’œuvre recherchez-vous ? Indiquez-moi un sujet, une technique, un artiste ou votre budget maximum.")}</div>
      {entries.length===0&&<div className="flex flex-wrap gap-2">{suggestions.map(s=><button key={s} disabled={busy} onClick={()=>send(s)} className="min-h-11 rounded-full border border-neutral-300 px-4 text-sm hover:border-[#783b46]">{s}</button>)}</div>}
      {entries.map((e,index)=><div key={index} className="space-y-4">
        <div className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap break-words rounded-xl rounded-tr-none bg-[#242424] px-4 py-3 text-sm text-white sm:max-w-[70%]">{e.user}</div>
        {e.reply?<div className="space-y-3"><div className="max-w-3xl whitespace-pre-wrap break-words rounded-xl rounded-tl-none bg-[#f4f1f0] p-4 text-sm leading-6">{e.reply.text}</div>
          {e.reply.artworks.length>0&&<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{e.reply.artworks.map(a=><article key={a.id} className={"min-w-0 overflow-hidden rounded-lg border "+(focus===a.id?"border-[#783b46]":"border-neutral-200")}><div className="relative aspect-[5/4] bg-[#f5f4f2]"><Image src={a.image} alt={a.title} fill sizes="(max-width:640px) 90vw,(max-width:1024px) 45vw, 300px" className="object-contain p-2"/></div><div className="space-y-2 p-3"><Link href={"/products/"+encodeURIComponent(a.slug)} className="block break-words text-sm font-medium underline">{a.title}</Link><p className="font-medium">{fmt.format(a.price)}</p>{a.dimensions&&<p className="text-xs text-neutral-600">{a.dimensions}</p>}<button disabled={busy} className={"min-h-11 w-full rounded border px-3 text-sm "+(focus===a.id?"border-[#783b46] bg-[#f7eff0]":"border-neutral-300")} onClick={()=>{setFocus(a.id);setChosenTitle(a.title);}}>{focus===a.id?t("Selected for questions","Sélectionnée pour les questions"):t("Ask about this work","Poser une question")}</button><SelectArtwork id={a.id}/>{e.reply?.offerAvailable&&<Link href={"/negotiation?item="+encodeURIComponent(a.id)} className="block min-h-11 rounded bg-[#783b46] px-3 py-3 text-center text-sm font-medium text-white">{t("Make an offer","Faire une offre")}</Link>}</div></article>)}</div>}
          {e.reply.rephrase&&<button disabled={busy} className="min-h-11 rounded border px-3 text-sm" onClick={()=>send(e.reply!.rephrase!,true)}>{t("Try suggested search: ","Essayer cette recherche : ")}{e.reply.rephrase}</button>}
          {e.reply.contact&&<Link href={"/contact?"+new URLSearchParams({request:e.user.slice(0,240),...(chosenTitle?{artwork:chosenTitle.slice(0,200)}:{})}).toString()} className="inline-flex min-h-11 items-center underline text-sm">{t("Ask Poykee directly","Contacter Poykee")}</Link>}
        </div>:<p className="text-sm text-neutral-500">{t("Searching the collection…","Recherche dans la collection…")}</p>}
      </div>)}
      <div ref={section}/>
    </div>
    <div className="border-t border-neutral-200 p-4 sm:p-6">
      {chosenTitle&&<div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded bg-[#f7eff0] px-3 py-2 text-xs"><span className="break-words">{t("Question about: ","Question sur : ")}{chosenTitle}</span><button className="min-h-10 underline" onClick={()=>{setFocus(null);setChosenTitle("");}}>{t("Clear","Retirer")}</button></div>}
      <form onSubmit={event=>{event.preventDefault();send(input);}} className="flex flex-col gap-2 sm:flex-row"><label htmlFor="concierge-message" className="sr-only">{t("Your message","Votre message")}</label><input id="concierge-message" value={input} onChange={e=>setInput(e.target.value)} maxLength={MAX_MESSAGE} disabled={busy||full} className="min-h-12 min-w-0 flex-1 rounded-lg border border-neutral-300 px-4 text-base" placeholder={t("Your request or question…","Votre demande ou question…")}/><button disabled={busy||full||!input.trim()} type="submit" className="min-h-12 rounded-lg bg-[#783b46] px-6 font-medium text-white disabled:opacity-50">{t("Send","Envoyer")}</button></form>
      {ai&&<label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={aiConsent} onChange={e=>setAiConsent(e.target.checked)}/>{t("Admin-only AI trial: allow the current non-personal search phrase to be sent to the model. No order data.","Essai IA administrateur : autoriser l’envoi de la recherche non personnelle au modèle. Aucune donnée de commande.")}</label>}
      {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}{full&&<p className="mt-3 text-sm">{t("Start a new conversation to keep searching.","Démarrez une nouvelle conversation pour poursuivre la recherche.")}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600"><span>{t("Do not enter personal or payment details in this conversation.","Ne saisissez pas de coordonnées personnelles ou bancaires ici.")}</span><TradeSelectionLink className="inline-flex min-h-11 items-center underline text-sm" label={t("Review my selection","Voir ma sélection")}/></div>
    </div>
  </section>;
}
