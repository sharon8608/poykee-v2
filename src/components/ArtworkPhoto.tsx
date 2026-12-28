"use client";
import {useState} from "react";
import Image from "next/image";
import {useLocale} from "./LocaleProvider";

export default function ArtworkPhoto({src,alt,primary=false}:{src:string;alt:string;primary?:boolean}){
  const [fallback,setFallback]=useState(false),[failed,setFailed]=useState(false);
  const fr=useLocale()==="fr";
  if(failed)return <div className="flex min-h-24 items-center justify-center bg-neutral-100 p-4 text-center text-sm text-neutral-600" role="status">{fr?"Photo indisponible actuellement. Contactez-nous pour une photo supplémentaire.":"Photograph temporarily unavailable. Contact us for an additional photo."}</div>;
  const className="h-auto w-full bg-neutral-100 object-contain "+(primary?"max-h-[65vh] lg:max-h-none":"");
  // Retry the actual original once if the image optimizer fails. Never
  // replace an unavailable view with an unrelated artwork or duplicate.
  return <Image src={src} alt={alt} width={1000} height={1200} sizes="(max-width: 1023px) 95vw, 48vw" priority={primary} unoptimized={fallback} onError={()=>fallback?setFailed(true):setFallback(true)} className={className}/>;
}
