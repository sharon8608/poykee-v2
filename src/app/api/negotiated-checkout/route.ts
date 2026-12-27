import {negotiatedCheckoutEnabled} from "@/lib/checkout/flags";
import {parseCheckoutInput} from "@/lib/checkout/model";
import {checkoutAction} from "@/lib/checkout/store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:object,status:number)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  if(!negotiatedCheckoutEnabled())return reply({error:"Checkout is not available yet."},503);
  if(request.headers.get("origin")!==(process.env.POYKEE_TRADE_ORIGIN||new URL(request.url).origin))return reply({error:"Invalid request origin."},403);
  if(!request.headers.get("content-type")?.toLowerCase().includes("application/json"))return reply({error:"JSON required."},415);
  if(Number(request.headers.get("content-length"))>8192)return reply({error:"Request too large."},413);
  let body:unknown;
  try{const raw=await request.text();if(raw.length>8192)return reply({error:"Request too large."},413);body=JSON.parse(raw);}catch{return reply({error:"Invalid request."},400);}
  const input=parseCheckoutInput(body);if(!input)return reply({error:"Invalid checkout request."},400);
  const r=await checkoutAction(input);
  if(input.action==="catalogue_purchase"&&(r.code==="ok"||r.code==="existing")&&r.id)return reply({success:true,id:r.id,existing:r.code==="existing"},200);
  if(r.code==="ok")return reply({success:true,...(r.provider_id?{id:r.provider_id}:{}),...(r.status?{status:r.status}:{})},200);
  if(r.code==="forbidden")return reply({error:"This checkout action is unavailable for your account."},403);
  if(r.code==="not_found")return reply({error:"Order not found."},404);
  if(r.code==="invalid")return reply({error:"Check the delivery or payment details."},400);
  if(r.code==="reconcile")return reply({error:"Payment verification pending. Please do not pay again. Contact Poykee if the status does not update."},409);
  if(input.action==="catalogue_purchase"&&(r.code==="amount_mismatch"||r.code==="stock_conflict"))return reply({error:"The price or verified availability changed. Refresh your selection or contact us before buying."},409);
  if(r.code==="conflict"||r.code==="stock_conflict"||r.code==="amount_mismatch")return reply({error:"Order status or availability changed. Please contact Poykee before attempting payment."},409);
  return reply({error:"Checkout is temporarily unavailable. If you already approved a payment, please do not pay again."},503);
}
