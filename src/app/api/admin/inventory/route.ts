import {getActor} from "@/lib/auth/server";
import {MAX_IMPORT_BYTES} from "@/lib/inventory/mac-register";
import {applyMacImport,previewMacImport} from "@/lib/inventory/store";
export const dynamic="force-dynamic";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  const origin=process.env.POYKEE_TRADE_ORIGIN||new URL(request.url).origin;
  if(request.headers.get("origin")!==origin)return reply({error:"Origine non autorisée."},403);
  const actor=await getActor();if(actor?.role!=="admin")return reply({error:"Administration requise."},403);
  const limit=MAX_IMPORT_BYTES+100000;
  const size=Number(request.headers.get("content-length")||"0");
  if(size>limit)return reply({error:"Fichier trop volumineux."},413);
  // Stream with a hard bound, including requests without Content-Length.
  const reader=request.body?.getReader();if(!reader)return reply({error:"Fichier manquant."},400);
  let bytes=0;const chunks:Uint8Array[]=[];
  for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>limit){await reader.cancel();return reply({error:"Fichier trop volumineux."},413);}chunks.push(part.value);}
  const raw=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
  let body:Record<string,unknown>;try{body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));if(!body||typeof body!=="object"||Array.isArray(body))throw Error();}catch{return reply({error:"Requête invalide."},400);}
  if(typeof body.csv!=="string"||typeof body.exportTime!=="string"||!["preview","apply"].includes(String(body.action)))return reply({error:"Fichier et date requis."},400);
  try{
    const preview=await previewMacImport(body.csv,body.exportTime);
    if(body.action==="preview")return reply(preview);
    if(!preview.writesEnabled)return reply({error:"Import réel désactivé; aucune écriture."},409);
    if(body.confirmation!=="VALIDER LE REGISTRE"||body.digest!==preview.digest)return reply({error:"La simulation a changé ou n’a pas été validée. Relancer la simulation."},409);
    const result=await applyMacImport(preview.plan,preview.digest,actor.id);
    return reply(result);
  }catch{return reply({error:"Import refusé. Vérifier le format, les conflits et l’accès à la base. Aucune modification partielle."},422);}
}
