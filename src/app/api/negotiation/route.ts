import {negotiationActor,submitNegotiation} from "@/lib/concierge/negotiation-store";
import {negotiationWritesEnabled} from "@/lib/concierge/negotiation-flags";
import {validateNegotiationInput} from "@/lib/concierge/negotiation-model";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:object,status:number)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  if(!negotiationWritesEnabled())return reply({error:"Online offers are not available yet."},503);
  if(request.headers.get("origin")!==(process.env.POYKEE_TRADE_ORIGIN||new URL(request.url).origin))return reply({error:"Invalid request origin."},403);
  if(!(await negotiationActor()))return reply({error:"An approved buyer account is required."},403);
  if(!request.headers.get("content-type")?.toLowerCase().includes("application/json"))return reply({error:"JSON required."},415);
  if(Number(request.headers.get("content-length"))>8192)return reply({error:"Request too large."},413);
  let data:unknown;
  try{const raw=await request.text();if(raw.length>8192)return reply({error:"Request too large."},413);data=JSON.parse(raw);}
  catch{return reply({error:"Invalid request."},400);}
  const input=validateNegotiationInput(data);
  if(!input)return reply({error:"Check your amount, selection and shipping confirmation."},400);
  const result=await submitNegotiation(input);
  if(result.code==="ok"||result.code==="existing")return reply({id:result.id},200);
  if(result.code==="forbidden")return reply({error:"An approved buyer account is required."},403);
  if(result.code==="not_found")return reply({error:"Negotiation unavailable."},404);
  if(result.code==="increase_offer")return reply({error:"Please enter a higher offer than your last one, or contact us."},409);
  if(result.code==="rate_limit")return reply({error:"Please contact Poykee to continue your offers."},429);
  if(result.code==="conflict")return reply({error:"This negotiation has changed. Refresh to see its current status."},409);
  if(result.code==="invalid")return reply({error:"Check the request."},400);
  return reply({error:"Offers are temporarily unavailable. Please try again."},503);
}
