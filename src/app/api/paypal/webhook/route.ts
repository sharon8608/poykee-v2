import {paypalWebhookEnabled,processPayPalCaptureWebhook} from "@/lib/checkout/webhook-store";
import {WEBHOOK_MAX_BYTES} from "@/lib/checkout/webhook-model";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(status:number)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  if(!paypalWebhookEnabled())return reply(503);
  if(!request.headers.get("content-type")?.toLowerCase().includes("application/json"))return reply(415);
  if(Number(request.headers.get("content-length"))>WEBHOOK_MAX_BYTES)return reply(413);
  if(!request.body)return reply(400);
  const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0,raw="";
  try{
    for(;;){
      const chunk=await reader.read();if(chunk.done)break;
      bytes+=chunk.value.byteLength;
      if(bytes>WEBHOOK_MAX_BYTES){await reader.cancel();return reply(413);}
      raw+=decoder.decode(chunk.value,{stream:true});
    }
    raw+=decoder.decode();
  }catch{return reply(400);}
  let event:unknown;try{event=JSON.parse(raw);}catch{return reply(400);}
  const result=await processPayPalCaptureWebhook(event,request.headers);
  // PayPal retries non-2xx. Keep an unsettled order reserved if signature
  // verification or independent provider reconciliation is unavailable.
  return reply(result==="invalid"?400:result==="retry"?503:204);
}
