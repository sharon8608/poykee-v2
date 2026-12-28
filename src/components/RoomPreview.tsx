"use client";
import {useEffect,useRef,useState,type PointerEvent} from "react";
import {useLocale} from "./LocaleProvider";

const walls=[{en:"Warm ivory",fr:"Ivoire chaud",color:"#e5ded1"},{en:"Olive",fr:"Olive",color:"#787e68"},{en:"Soft blue",fr:"Bleu doux",color:"#a7b6bc"}];
const supported=/^image\/(?:jpeg|png|webp|heic|heif|avif|gif)$/i;
const extension=/\.(?:jpe?g|png|webp|heic|heif|avif|gif)$/i;
const clamp=(value:number)=>Math.max(0,Math.min(100,value));
export default function RoomPreview({src,title,dimensions}:{src:string;title:string;dimensions:string|null}){
  const fr=useLocale()==="fr",t=(en:string,french:string)=>fr?french:en;
  const [wall,setWall]=useState(0),[size,setSize]=useState(27),[x,setX]=useState(50),[y,setY]=useState(39),[room,setRoom]=useState<string|null>(null),[ratio,setRatio]=useState(4/3),[error,setError]=useState(""),[frame,setFrame]=useState(false),[artFailed,setArtFailed]=useState(false);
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
    <p className="mt-2 text-sm text-neutral-600">{t("Photograph your wall, choose a photo from your device, or use one of our sample walls. Drag the artwork to position it.","Photographiez votre mur, choisissez une photo de votre appareil ou utilisez un mur de démonstration. Déplacez l’œuvre du bout du doigt.")}</p>
    <div className="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
      <button type="button" onClick={()=>cameraInput.current?.click()} className="btn gallery-action flex min-h-12 items-center justify-center gap-2"><span aria-hidden>◎</span>{t("Take a room photo","Prendre une photo")}</button>
      <button type="button" onClick={()=>galleryInput.current?.click()} className="btn btn-secondary min-h-12">{t("Choose a room photo","Choisir une photo")}</button>
      <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" aria-label={t("Take a room photo with the camera","Prendre une photo avec la caméra")} onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
      <input ref={galleryInput} type="file" className="hidden" accept="image/*" aria-label={t("Choose a room photo from your device","Choisir une photo de votre appareil")} onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
    </div>
    <p className="mt-2 text-xs text-neutral-500">{t("On compatible phones the first button opens the rear camera. Your photo stays on your device.","Sur un téléphone compatible, le premier bouton ouvre la caméra arrière. Votre photo reste sur votre appareil.")}</p>
    <div ref={stage} className="relative mt-4 overflow-hidden border border-neutral-200" style={{background:room?"#eee":walls[wall].color,aspectRatio:room?String(ratio):"4 / 3",maxHeight:"75vh"}}>
      {room?<img src={room} alt={t("Your room photograph","Votre photo d’intérieur")} className="absolute inset-0 h-full w-full object-contain" onLoad={e=>{const img=e.currentTarget;if(img.naturalWidth&&img.naturalHeight)setRatio(img.naturalWidth/img.naturalHeight);}} onError={()=>{clear();setError(t("Could not open this image. Try taking a new photo or selecting a JPG or PNG.","Impossible d’ouvrir cette image. Reprenez une photo ou choisissez un JPG ou PNG."));}}/>:<>
        <div className="absolute inset-0 bg-gradient-to-br from-white/25 via-transparent to-black/10"/>
        <div className="absolute inset-x-0 bottom-0 h-[19%] border-t-[7px] border-[#e6e1d7] bg-[#c4ad90] shadow-inner"/>
        <div className="absolute bottom-[13%] left-[21%] h-[16%] w-[58%] border-b-[7px] border-[#796550] bg-[#a58a68] shadow-lg"><div className="absolute left-[6%] top-full h-[34%] w-1.5 bg-[#645039]"/><div className="absolute right-[6%] top-full h-[34%] w-1.5 bg-[#645039]"/></div>
      </>}
      {!artFailed?<img src={src} alt={title} draggable={false} onError={()=>setArtFailed(true)} onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} className="absolute block h-auto max-h-[70%] cursor-grab touch-none select-none object-contain shadow-[2px_5px_13px_#0006] active:cursor-grabbing" style={{left:x+"%",top:y+"%",width:size+"%",transform:"translate(-50%,-50%)",border:frame?"5px solid #745b3d":"none"}}/>:<div className="absolute inset-0 grid place-items-center bg-white/70 p-6 text-center text-sm">{t("Artwork photo unavailable. Please contact Poykee.","Photo de l’œuvre indisponible. Veuillez contacter Poykee.")}</div>}
    </div>
    <div className="mt-3 flex flex-wrap gap-2">{walls.map((w,i)=><button type="button" key={w.en} aria-pressed={!room&&wall===i} onClick={()=>{clear();setWall(i);}} className={"flex min-h-11 items-center gap-2 rounded border px-3 text-xs "+(!room&&wall===i?"border-neutral-900":"border-neutral-300")}><span aria-hidden className="h-4 w-4 rounded-full border border-black/15" style={{background:w.color}}/>{fr?w.fr:w.en}</button>)}</div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-medium sm:col-span-2">{t("Artwork size","Taille de l’œuvre")}<input className="mt-2 block w-full accent-[#78383f]" type="range" min="10" max="70" value={size} onChange={e=>setSize(Number(e.target.value))}/></label>
      <label className="text-xs font-medium">{t("Horizontal position","Position horizontale")}<input className="mt-2 block w-full accent-[#78383f]" type="range" min="0" max="100" value={x} onChange={e=>setX(Number(e.target.value))}/></label>
      <label className="text-xs font-medium">{t("Vertical position","Position verticale")}<input className="mt-2 block w-full accent-[#78383f]" type="range" min="0" max="100" value={y} onChange={e=>setY(Number(e.target.value))}/></label>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {room&&<button type="button" onClick={clear} className="min-h-11 text-xs underline">{t("Remove photo","Retirer la photo")}</button>}
      <button type="button" onClick={resetPosition} className="min-h-11 text-xs underline">{t("Reset placement","Réinitialiser la position")}</button>
      <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={frame} onChange={e=>setFrame(e.target.checked)}/>{t("Preview a decorative frame","Simuler un cadre décoratif")}</label>
    </div>
    {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    <p className="mt-3 text-xs leading-5 text-neutral-600">{t("Illustrative preview, not an exact scale or a frame included in the sale. Your room photo is not uploaded or stored by Poykee.","Simulation indicative, sans échelle garantie ni cadre inclus dans la vente. Votre photo n’est ni envoyée ni stockée par Poykee.")}</p>
  </section>;
}
