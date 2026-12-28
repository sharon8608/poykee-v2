"use client";
import type {CSSProperties} from "react";
import {sanitizedCrop,type Crop} from "@/lib/room-geometry";
// Clip only the preview layer; the original listing photograph is unchanged.
// A CSS mask keeps the full original pixel data and never re-generates art.
export default function CroppedArtwork({src,title,crop,aspect,frame=false}:{src:string;title:string;crop:Crop;aspect:number;frame?:boolean}){
 const c=sanitizedCrop(crop),w=1-c.left-c.right,h=1-c.top-c.bottom;
 const shape=c.shape==="oval"?"50%":"0";
 return <div className="relative w-full" style={{aspectRatio:aspect,filter:"drop-shadow(1px 3px 3px #241b1450)"}}>
   <div className="absolute inset-0 overflow-hidden" style={{borderRadius:shape,outline:frame?"3px ridge #856b48":"none"}}>
    <img src={src} alt={title} draggable={false} className="absolute max-w-none select-none" style={{width:(100/w)+"%",height:(100/h)+"%",maxWidth:"none",left:(-c.left/w*100)+"%",top:(-c.top/h*100)+"%",pointerEvents:"none"} as CSSProperties}/>
   </div>
 </div>;
}
