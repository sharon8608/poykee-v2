import {getActor} from "@/lib/auth/server";
import {getLocale,getT} from "@/lib/i18n/server";
import {conversationInventory} from "@/lib/concierge/conversation-store";
import {converse,validateMessages} from "@/lib/concierge/conversation";
import {negotiationWritesEnabled} from "@/lib/concierge/negotiation-flags";
import {aiRephrase} from "@/lib/concierge/ai-rephrase";
import {previewLocked} from "@/lib/preview-safety";
export const dynamic="force-dynamic";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  if(request.headers.get("origin")!==(process.env.POYKEE_TRADE_ORIGIN||new URL(request.url).origin))return reply({error:"Invalid origin."},403);
  if(previewLocked())return reply({error:"Preview locked."},403);
  const reader=request.body?.getReader();if(!reader)return reply({error:"Invalid request."},400);
  const decoder=new TextDecoder();let body="",size=0;
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>16000){await reader.cancel();return reply({error:"Request too large."},413);}body+=decoder.decode(part.value,{stream:true});}
  let data:Record<string,unknown>;try{data=JSON.parse(body+decoder.decode());if(!data||typeof data!=="object"||Array.isArray(data))throw Error();}catch{return reply({error:"Invalid request."},400);}
  const messages=validateMessages(data.messages);if(!messages)return reply({error:"Invalid conversation."},400);
  const focus=typeof data.focusId==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(data.focusId)?data.focusId:null;
  const lang=await getLocale(),t=await getT();
  const inventory=await conversationInventory().catch(()=>null);
  const result=converse({messages,focusId:focus,products:inventory?.products??null,facts:inventory?.facts??[],lang,verified:inventory?.verified===true,negotiationEnabled:negotiationWritesEnabled()});
  if(result.kind==="clarify")result.text=t(result.text);
  if(data.ai===true&&inventory&&["clarify","search"].includes(result.kind)&&!result.count){
    const actor=await getActor(),suggestion=await aiRephrase(actor,messages.at(-1)!,lang);
    if(suggestion)result.rephrase=suggestion;
  }
  return reply(result);
}
