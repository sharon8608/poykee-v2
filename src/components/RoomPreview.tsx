"use client";
import {useEffect,useRef,useState,type PointerEvent} from "react";
import {useLocale} from "./LocaleProvider";

const sample="/interiors/heritage-living-room.webp";
const supported=/^image\/(?:jpeg|png|webp|heic|heif|avif|gif)$/i;
const extension=/\.(?:jpe?g|png|webp|heic|heif|avif|gif)$/i;
const clamp=(value:number)=>Math.max(0,Math.min(100,value));
export default function RoomPreview({src,title,dimensions}:{src:string;title:string;dimensions:string|null}){
  const fr=useLocale()==="fr",t=(en:string,french:string)=>fr?french:en;
  const [size,setSize]=useState(27),[x,setX]=useState(50),[y,setY]=useState(39),[room,setRoom]=useState<string|null>(null),[ratio,setRatio]=useState(4/3),[error,setError]=useState(""),[frame,setFrame]=useState(false),[artFailed,setArtFailed]=useState(false);
  const objectUrl=useRef<string|null>(null),stage=useRef<HTMLDivElement>(null),galleryInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null);
  const drag=useRef<{id:number;dx:number;dy:number}|null>(null);
  useEffect(()=>()=>{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);},[]);
  function resetPosition(){setX(50);setY(39);setSize(27);}
  function choose(file?:File){
    if(!file)return;
    if(!(supported.test(file.type)||(!file.type&&extension.test(file.name)))||file.size>25*1024*1024){setError(t("Choose a supported image of up to 25 MB (JPG, PNG, WebP or compatible phone photo).","Choisissez une image compatible de 25 Mo maximum (JPG, PNG, WebP ou photo de téléphone)."));return;}
    if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);
    const url=URL.createObjectURL(file);objectUrl.current=url;setRoom(url);setRatio(4/3);setError("");resetPosition();
  }
  function clear(){if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;setRoom(null);setRatio(4/3);setError("");resetPosition();}
  function start(e:PointerEvent<HTMLImageElement>){
    if(!stage.current||e.button!==0)return;
    const rect=stage.current.getBoundingClientRect();
    drag.current={id:e.pointerId,dx:(e.clientX-rect.left)/rect.width*100-x,dy:(e.clientY-rect.top)/rect.height*100-y};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent<HTMLImageElement>){
    if(!stage.current||drag.current?.id!==e.pointerId)return;
    const r=stage.current.getBoundingClientRect(),dx=drag.current.dx,dy=drag.current.dy;
    setX(clamp((e.clientX-r.left)/r.width*100-dx));setY(clamp((e.clientY-r.top)/r.height*100-dy));
  }
  function stop(){drag.current=null;}
  return <section id="in-room" className="scroll-mt-8 border-t border-neutral-200 pt-6">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl tracking-tight">{t("See it in your room","Voyez-la dans votre intérieur")}</h2><span className="text-xs text-neutral-600">{dimensions||t("Approximate scale","Échelle indicative")}</span></div>
    <p className="mt-2 text-sm text-neutral-600">{t("Photograph your wall, choose a photo from your device, or use our sample interior. Drag the artwork to position it.","Photographiez votre mur, choisissez une photo de votre appareil ou utilisez notre intérieur de démonstration. Déplacez l’œuvre du bout du doigt.")}</p>
    <div className="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
      <button type="button" onClick={()=>cameraInput.current?.click()} className="btn gallery-action flex min-h-12 items-center justify-center gap-2"><span aria-hidden>◎</span>{t("Take a room photo","Prendre une photo")}</button>
      <button type="button" onClick={()=>galleryInput.current?.click()} className="btn btn-secondary min-h-12">{t("Choose a room photo","Choisir une photo")}</button>
      <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" aria-label={t("Take a room photo with the camera","Prendre une photo avec la caméra")} onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
      <input ref={galleryInput} type="file" className="hidden" accept="image/*" aria-label={t("Choose a room photo from your device","Choisir une photo de votre appareil")} onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
    </div>
    <p className="mt-2 text-xs text-neutral-500">{t("On compatible phones the first button opens the rear camera. Your photo stays on your device.","Sur un téléphone compatible, le premier bouton ouvre la caméra arrière. Votre photo reste sur votre appareil.")}</p>
    <div ref={stage} className="relative mt-4 overflow-hidden border border-neutral-200" style={{background:"#e5ded1",aspectRatio:room?String(ratio):"4 / 3",maxHeight:"75vh"}}>
      {room?<img src={room} alt={t("Your room photograph","Votre photo d’intérieur")} className="absolute inset-0 h-full w-full object-contain" onLoad={e=>{const img=e.currentTarget;if(img.naturalWidth&&img.naturalHeight)setRatio(img.naturalWidth/img.naturalHeight);}} onError={()=>{clear();setError(t("Could not open this image. Try taking a new photo or selecting a JPG or PNG.","Impossible d’ouvrir cette image. Reprenez une photo ou choisissez un JPG ou PNG."));}}/>:<img src={sample} alt={t("Sample living room with an antique walnut sideboard","Intérieur de démonstration avec buffet ancien en noyer")} className="absolute inset-0 h-full w-full object-cover" draggable={false}/> }
      {!artFailed?<img src={src} alt={title} draggable={false} onError={()=>setArtFailed(true)} onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} className="absolute block h-auto max-h-[70%] cursor-grab touch-none select-none object-contain shadow-[2px_5px_10px_#241b1450] active:cursor-grabbing" style={{left:x+"%",top:y+"%",width:size+"%",transform:"translate(-50%,-50%)",border:frame?"clamp(3px,0.5vw,7px) ridge #8d683c":"none"}}/>:<div className="absolute inset-0 grid place-items-center bg-white/70 p-6 text-center text-sm">{t("Artwork photo unavailable. Please contact Poykee.","Photo de l’œuvre indisponible. Veuillez contacter Poykee.")}</div>}
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs text-neutral-600">{room?t("Your photograph","Votre photo"):t("Sample interior","Intérieur de démonstration")}</span>
      {room&&<button type="button" className="min-h-11 text-sm underline" onClick={clear}>{t("Use sample interior","Revenir à l’intérieur de démonstration")}</button>}
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-medium sm:col-span-2">{t("Artwork size","Taille de l’œuvre")}<input className="mt-2 block w-full accent-[#78383f]" type="range" min="10" max="70" value={size} onChange={e=>setSize(Number(e.target.value))}/></label>
      <label className="text-xs font-medium">{t("Horizontal position","Position horizontale")}<input className="mt-2 block w-full accent-[#78383f]" type="range" min="0" max="100" value={x} onChange={e=>setX(Number(e.target.value))}/></label>
      <label className="text-xs font-medium">{t("Vertical position","Position verticale")}<input className="mt-2 block w-full accent-[#78383f]" type="range" min="0" max="100" value={y} onChange={e=>setY(Number(e.target.value))}/></label>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-3">

      <button type="button" onClick={resetPosition} className="min-h-11 text-xs underline">{t("Reset placement","Réinitialiser la position")}</button>
      <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={frame} onChange={e=>setFrame(e.target.checked)}/>{t("Preview a decorative frame","Simuler un cadre décoratif")}</label>
    </div>
    {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    <p className="mt-3 text-xs leading-5 text-neutral-600">{t("Illustrative preview, not an exact scale or a frame included in the sale. Your room photo is not uploaded or stored by Poykee.","Simulation indicative, sans échelle garantie ni cadre inclus dans la vente. Votre photo n’est ni envoyée ni stockée par Poykee.")}</p>
  </section>;
}
