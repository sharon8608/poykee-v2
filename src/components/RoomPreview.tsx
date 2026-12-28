"use client";
import {useEffect,useRef,useState,type PointerEvent} from "react";
import {useLocale} from "./LocaleProvider";
import CroppedArtwork from "./CroppedArtwork";
import {reviewedCrop,fullCrop,sanitizedCrop,estimatedCrop,cropAspect,scaleForRoom,demoPosition,wallWidthFromReference,SAMPLE_WALL_WIDTH_CM,SAMPLE_REFERENCE_CM,SAMPLE_ASPECT,type Crop,type ArtworkSize,type Point} from "@/lib/room-geometry";

const sample="/interiors/heritage-living-room.webp";
const supported=/^image\/(?:jpeg|png|webp|heic|heif|avif|gif)$/i;
const extension=/\.(?:jpe?g|png|webp|heic|heif|avif|gif)$/i;
const clamp=(value:number)=>Math.max(0,Math.min(100,value));
export default function RoomPreview({src,title,dimensions,physicalSize}:{src:string;title:string;dimensions:string|null;physicalSize:ArtworkSize|null}){
 const fr=useLocale()==="fr",t=(en:string,french:string)=>fr?french:en;
 const exact=reviewedCrop(src);
 const [crop,setCrop]=useState<Crop>(exact||fullCrop),[cropStatus,setCropStatus]=useState<"reviewed"|"pending"|"suggested"|"manual"|"needed">(exact?"reviewed":"pending"),[edit,setEdit]=useState(false),[originalAspect,setOriginalAspect]=useState(1),[artFailed,setArtFailed]=useState(false);
 const [size,setSize]=useState(20),[position,setPosition]=useState<{x:number;y:number}|null>(null),[room,setRoom]=useState<string|null>(null),[ratio,setRatio]=useState(SAMPLE_ASPECT),[error,setError]=useState(""),[frame,setFrame]=useState(false);
 const [points,setPoints]=useState<Point[]>([]),[reference,setReference]=useState(""),[calibrating,setCalibrating]=useState(false);
 const objectUrl=useRef<string|null>(null),stage=useRef<HTMLDivElement>(null),galleryInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null);
 const drag=useRef<{id:number;dx:number;dy:number}|null>(null);
 useEffect(()=>()=>{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);},[]);
 useEffect(()=>{
   let active=true;
   const image=new Image();
   image.onload=()=>{if(!active)return;setOriginalAspect(image.naturalWidth/image.naturalHeight);};
   image.onerror=()=>{if(active)setArtFailed(true);};image.src=src;
   if(!exact){
     // Same-origin optimized rendition for pixel analysis. No user room data
     // leaves the device; failure goes to manual crop, not a false result.
     const preview=new Image();
     preview.onload=()=>{
       if(!active)return;
       try{
         const canvas=document.createElement("canvas"),factor=Math.min(1,240/Math.max(preview.naturalWidth,preview.naturalHeight));
         canvas.width=Math.round(preview.naturalWidth*factor);canvas.height=Math.round(preview.naturalHeight*factor);
         const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error();
         ctx.drawImage(preview,0,0,canvas.width,canvas.height);
         const detected=estimatedCrop(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
         if(detected){setCrop(detected);setCropStatus("suggested");}else{setCropStatus("needed");setEdit(true);}
       }catch{setCropStatus("needed");setEdit(true);}
     };
     preview.onerror=()=>{if(active){setCropStatus("needed");setEdit(true);}};
     preview.src="/_next/image?url="+encodeURIComponent(src)+"&w=640&q=75";
   }
   return()=>{active=false;};
 },[src]); // Exact source URL changes only with a different artwork.
 const a=cropAspect(originalAspect,crop),referenceCm=Number(reference.replace(",", "."))*(fr?1:2.54);
 const wallWidth=room?wallWidthFromReference(points,referenceCm,ratio):SAMPLE_WALL_WIDTH_CM;
 const scaled=scaleForRoom(physicalSize,a,wallWidth,ratio,size);
 const x=position?.x??50,y=position?.y??(room?42:demoPosition(scaled.height));
 const visible=cropStatus!=="needed"&&cropStatus!=="pending"&&!artFailed;
 function resetPosition(){setPosition(null);setSize(20);}
 function choose(file?:File){
   if(!file)return;
   if(!(supported.test(file.type)||(!file.type&&extension.test(file.name)))||file.size>25*1024*1024){setError(t("Choose an image up to 25 MB.","Choisissez une image compatible de 25 Mo maximum."));return;}
   if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);
   const url=URL.createObjectURL(file);objectUrl.current=url;setRoom(url);setRatio(SAMPLE_ASPECT);setPoints([]);setReference("");setCalibrating(false);setError("");resetPosition();
 }
 function clear(){if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;setRoom(null);setRatio(SAMPLE_ASPECT);setPoints([]);setReference("");setCalibrating(false);setError("");resetPosition();}
 function start(e:PointerEvent<HTMLDivElement>){
   if(!stage.current||e.button!==0||calibrating)return;
   const rect=stage.current.getBoundingClientRect();drag.current={id:e.pointerId,dx:(e.clientX-rect.left)/rect.width*100-x,dy:(e.clientY-rect.top)/rect.height*100-y};e.currentTarget.setPointerCapture(e.pointerId);
 }
 function move(e:PointerEvent<HTMLDivElement>){
   if(!stage.current||drag.current?.id!==e.pointerId)return;
   const r=stage.current.getBoundingClientRect();setPosition({x:clamp((e.clientX-r.left)/r.width*100-drag.current.dx),y:clamp((e.clientY-r.top)/r.height*100-drag.current.dy)});
 }
 function stop(){drag.current=null;}
 function point(e:PointerEvent<HTMLDivElement>){
   if(!calibrating||!stage.current)return;
   const r=stage.current.getBoundingClientRect(),p={x:clamp((e.clientX-r.left)/r.width*100)/100,y:clamp((e.clientY-r.top)/r.height*100)/100};
   setPoints(old=>old.length===1?[...old,p]:[p]);
   if(points.length===1)setCalibrating(false);
 }
 function cropChange(key:keyof Pick<Crop,"left"|"top"|"right"|"bottom">,value:number){setCrop(c=>sanitizedCrop({...c,[key]:value/100}));}
 return <section id="in-room" className="scroll-mt-8 border-t border-neutral-200 pt-6">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl tracking-tight">{t("See it in your room","Voyez-la dans votre intérieur")}</h2><span className="text-xs text-neutral-600">{dimensions||t("Measurements to confirm","Dimensions à confirmer")}</span></div>
   <p className="mt-2 text-sm leading-6 text-neutral-600">{t("Try the actual artwork at its recorded size. Upload your own wall or use the sample interior.","Visualisez l’œuvre selon ses dimensions documentées. Photographiez votre mur ou utilisez notre intérieur de démonstration.")}</p>
   <div className="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
     <button type="button" onClick={()=>cameraInput.current?.click()} className="btn gallery-action min-h-12">{t("Take a room photo","Prendre une photo")}</button>
     <button type="button" onClick={()=>galleryInput.current?.click()} className="btn btn-secondary min-h-12">{t("Choose a room photo","Choisir une photo")}</button>
     <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" aria-label={t("Take a room photo with the camera","Prendre une photo avec la caméra")} onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
     <input ref={galleryInput} type="file" className="hidden" accept="image/*" aria-label={t("Choose a room photo from your device","Choisir une photo de votre appareil")} onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
   </div>
   <div ref={stage} onPointerDown={point} className={"relative mx-auto mt-4 w-full overflow-hidden border border-neutral-200 "+(calibrating?"cursor-crosshair touch-none":"")} style={{background:"#e5ded1",aspectRatio:ratio,maxWidth:"min(100%, "+(75*ratio)+"vh)"}}>
     {room?<img src={room} alt={t("Your room photograph","Votre photo d’intérieur")} className="absolute inset-0 h-full w-full object-contain" onLoad={e=>{const im=e.currentTarget;if(im.naturalWidth&&im.naturalHeight)setRatio(im.naturalWidth/im.naturalHeight);}} onError={()=>{clear();setError(t("Could not open this photo. Try a JPG or PNG.","Impossible d’ouvrir cette photo. Essayez un JPG ou PNG."));}}/>:<img src={sample} alt={t("Sample living room with an antique walnut sideboard","Intérieur de démonstration avec buffet ancien en noyer")} className="absolute inset-0 h-full w-full object-cover" draggable={false}/>}
     {visible&&!calibrating&&<div data-room-artwork className="absolute cursor-grab touch-none select-none active:cursor-grabbing" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} style={{left:x+"%",top:y+"%",width:scaled.width+"%",transform:"translate(-50%,-50%)"}}><CroppedArtwork src={src} title={title} crop={crop} aspect={a} frame={frame}/></div>}
     {calibrating&&<div className="absolute inset-x-2 top-2 z-10 rounded bg-black/75 p-2 text-center text-xs text-white pointer-events-none">{points.length===1?t("Tap the other end of the reference","Touchez l’autre extrémité du repère"):t("Tap the first end of a known length","Touchez la première extrémité d’une longueur connue")}</div>}
     {room&&points.map((p,i)=><span key={i} aria-hidden className="pointer-events-none absolute z-10 h-3 w-3 rounded-full border-2 border-white bg-[#78383f] shadow" style={{left:p.x*100+"%",top:p.y*100+"%",transform:"translate(-50%,-50%)"}}/>)}
   </div>
   <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
    <span>{room?t("Your photograph","Votre photo"):t("Sample interior","Intérieur de démonstration")} · {scaled.physical?t("Size based on documented measurements","Échelle basée sur les dimensions documentées"):t("Approximate, not to scale","Aperçu non calibré")}</span>
    {room&&<button type="button" className="min-h-11 underline" onClick={clear}>{t("Use sample interior","Revenir au décor")}</button>}
   </div>
   {!room&&<p className="mt-1 text-xs text-neutral-500">{t("Reference: simulated "+(SAMPLE_REFERENCE_CM/2.54).toFixed(1)+"-inch sideboard; artwork shown in proportion.","Repère : buffet de "+SAMPLE_REFERENCE_CM+" cm simulés ; œuvre affichée proportionnellement.")}</p>}
   {room&&<div className="mt-3 rounded border border-neutral-200 p-3 text-sm">
     <p className="font-medium">{t("Calibrate your wall","Calibrer votre mur")}</p><p className="mt-1 text-xs leading-5 text-neutral-600">{t("Mark both ends of a known length (e.g. a sideboard on the same wall) and enter its actual size.","Marquez les deux extrémités d’une longueur connue sur le même mur, puis indiquez sa dimension réelle.")}</p>
     <div className="mt-2 flex flex-wrap items-end gap-2"><button type="button" className="btn btn-secondary min-h-11" onClick={()=>{setPoints([]);setCalibrating(true);}}>{t("Mark two points","Marquer deux points")}</button><label className="text-xs">{t("Reference length (in)","Longueur du repère (cm)")}<input type="number" min=".1" step=".1" value={reference} onChange={e=>setReference(e.target.value)} className="mt-1 block w-28 rounded border px-2 py-2 text-base"/></label></div>
   </div>}
   {cropStatus==="pending"&&<p className="mt-3 text-sm text-neutral-600">{t("Preparing artwork outline…","Préparation du contour de l’œuvre…")}</p>}
   {cropStatus==="needed"&&<p className="mt-3 text-sm text-neutral-700">{t("The artwork boundary could not be identified reliably. Adjust the outline below before previewing.","Contour non identifié avec certitude. Ajustez le détourage ci-dessous avant la simulation.")}</p>}
   <div className="mt-3 flex flex-wrap items-center gap-3">
    <button type="button" onClick={()=>setEdit(!edit)} className="min-h-11 text-xs underline">{edit?t("Hide crop controls","Masquer le détourage"):t("Adjust artwork outline","Ajuster le détourage")}</button>
    <button type="button" onClick={resetPosition} className="min-h-11 text-xs underline">{t("Reset placement","Réinitialiser la position")}</button>
    <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={frame} onChange={e=>setFrame(e.target.checked)}/>{t("Preview a decorative frame","Simuler un cadre décoratif")}</label>
   </div>
   {edit&&<div className="mt-2 rounded border border-neutral-200 p-3">
    <h3 className="text-sm font-medium">{t("Artwork outline","Contour de l’œuvre")}</h3>
    <div className="mx-auto mt-2 max-w-64"><CroppedArtwork src={src} title={title} crop={crop} aspect={a}/></div>
    <div className="mt-3 flex gap-2">{(["rect","oval"] as const).map(shape=><button type="button" key={shape} aria-pressed={crop.shape===shape} onClick={()=>setCrop(c=>({...c,shape}))} className={"min-h-11 rounded border px-3 text-xs "+(crop.shape===shape?"border-black bg-neutral-100":"border-neutral-300")}>{shape==="rect"?t("Rectangle","Rectangle"):t("Oval","Ovale")}</button>)}</div>
    <div className="mt-3 grid grid-cols-2 gap-3">{([["left","Left","Gauche"],["right","Right","Droite"],["top","Top","Haut"],["bottom","Bottom","Bas"]] as const).map(([key,en,french])=><label key={key} className="text-xs">{t(en,french)}<input type="range" min="0" max="70" step=".5" value={crop[key]*100} onChange={e=>cropChange(key,Number(e.target.value))} className="mt-2 block w-full accent-[#78383f]"/></label>)}</div>
    <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="btn gallery-action min-h-11" onClick={()=>{setCropStatus("manual");setEdit(false);resetPosition();}}>{t("Use this outline","Utiliser ce contour")}</button><button type="button" className="btn btn-secondary min-h-11" onClick={()=>setCrop(exact||fullCrop)}>{t("Reset outline","Réinitialiser le contour")}</button></div>
   </div>}
   {cropStatus==="suggested"&&<p className="mt-1 text-xs text-neutral-500">{t("Suggested outline: adjust if the original edge needs correction.","Contour suggéré : ajustez si nécessaire.")}</p>}
   {!scaled.physical&&visible&&<label className="mt-3 block text-xs font-medium">{t("Approximate artwork size","Taille indicative")}<input className="mt-2 block w-full accent-[#78383f]" type="range" min="5" max="75" value={size} onChange={e=>setSize(Number(e.target.value))}/></label>}
   {!scaled.fits&&<p className="mt-2 text-xs text-neutral-700">{t("This artwork exceeds the visible area at the selected scale.","L’œuvre dépasse la zone visible à cette échelle.")}</p>}
   {artFailed&&<p role="alert" className="mt-2 text-sm text-red-700">{t("Artwork photo unavailable.","Photo de l’œuvre indisponible.")}</p>}
   {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
   <p className="mt-3 text-xs leading-5 text-neutral-600">{t("Illustrative preview only. The original artwork photo is never altered. A frame is not included unless stated. Your room photo stays on your device.","Simulation indicative. La photo originale de l’œuvre n’est jamais modifiée. Cadre non inclus sauf mention. Votre photo reste sur votre appareil.")}</p>
 </section>;
}
