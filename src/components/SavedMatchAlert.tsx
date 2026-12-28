"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useLocale} from "./LocaleProvider";
import {newMatchIds} from "@/lib/concierge/match-alerts";
export default function SavedMatchAlert({searchId,ids,href}:{searchId:string;ids:string[]|null;href:string}){
 const fr=useLocale()==="fr",t=(en:string,french:string)=>fr?french:en,key="poykee-match-baseline-v1:"+searchId;
 const [prior,setPrior]=useState<string[]|null>(null),[ready,setReady]=useState(false),[storageError,setStorageError]=useState(false);
 useEffect(()=>{try{const stored=window.localStorage.getItem(key);if(stored){const v=JSON.parse(stored);if(Array.isArray(v)&&v.every(id=>typeof id==="string"))setPrior(v);}}catch{setStorageError(true);}setReady(true);},[key]);
 function mark(){if(!ids)return;try{window.localStorage.setItem(key,JSON.stringify(ids));setPrior(ids);setStorageError(false);}catch{setStorageError(true);}}
 if(ids===null)return <p className="mt-3 text-xs text-neutral-600">{t("Catalogue temporarily unavailable; no alert state changed.","Catalogue indisponible ; suivi inchangé.")}</p>;
 const newer=prior===null?[]:newMatchIds(ids,prior);
 return <div className="mt-3 rounded border border-neutral-200 bg-[#faf8f4] p-3">
  <p className="text-sm font-medium">{ids.length} {t("matching works now","œuvres correspondantes actuellement")}</p>
  {ready&&prior!==null&&<p className="mt-1 text-xs text-neutral-700">{newer.length?newer.length+" "+t("new matches since your last check","nouvelles correspondances depuis votre dernier contrôle"):t("No new matches since your last check.","Aucune nouvelle correspondance depuis votre dernier contrôle.")}</p>}
  <div className="mt-2 flex flex-wrap gap-3"><Link href={href} className="min-h-11 inline-flex items-center underline text-xs">{t("View matches","Voir les résultats")}</Link>{ready&&<button type="button" onClick={mark} className="min-h-11 text-xs underline">{prior===null?t("Track changes on this device","Suivre les nouveautés sur cet appareil"):t("Mark current matches as seen","Marquer les résultats comme vus")}</button>}</div>
  {storageError&&<p className="text-xs text-neutral-600">{t("Device storage is unavailable.","Stockage de l’appareil indisponible.")}</p>}
 </div>;
}
