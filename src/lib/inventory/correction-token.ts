import "server-only";
import {createHmac,timingSafeEqual} from "node:crypto";
import type {CorrectionIntent} from "./correction-model";

function signature(body:string){
 const secret=process.env.SUPABASE_SECRET_KEY;
 if(!secret)throw new Error("Inventory configuration missing");
 return createHmac("sha256",secret).update("poykee-inventory-correction-v1:").update(body).digest();
}
export function issueCorrection(i:CorrectionIntent){
 const payload=Buffer.from(JSON.stringify(i)).toString("base64url");
 return payload+"."+signature(payload).toString("base64url");
}
export function readCorrection(raw:string,actor:string):CorrectionIntent|null{
 if(raw.length>8000||!/^[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+$/.test(raw))return null;
 try{
  const [payload,sig]=raw.split(".");
  const claimed=Buffer.from(sig,"base64url");const expected=signature(payload);
  if(claimed.length!==expected.length||!timingSafeEqual(claimed,expected))return null;
  const i=JSON.parse(Buffer.from(payload,"base64url").toString()) as CorrectionIntent;
  return i.actor===actor&&Number.isFinite(i.until)&&Date.now()<i.until?i:null;
 }catch{return null;}
}
