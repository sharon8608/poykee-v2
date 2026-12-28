"use client";
import {useState} from "react";
import Image from "next/image";
import {useLocale} from "./LocaleProvider";
export default function CatalogThumbnail({src,alt}:{src:string|undefined;alt:string}){
 const [original,setOriginal]=useState(false),[failed,setFailed]=useState(false);
 const fr=useLocale()==="fr";
 if(!src||failed)return <div className="flex h-full w-full items-center justify-center p-3 text-center text-xs text-neutral-500" role="status">{fr?"Photo temporairement indisponible":"Photograph temporarily unavailable"}</div>;
 return <Image src={src} alt={alt} fill sizes="(max-width:767px) 46vw,(max-width:1279px) 30vw,25vw" unoptimized={original} onError={()=>original?setFailed(true):setOriginal(true)} className="object-contain p-2 transition duration-300 group-hover:scale-[1.025] sm:p-3"/>;
}
