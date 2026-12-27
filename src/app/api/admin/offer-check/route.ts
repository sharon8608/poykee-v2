import { getActor,tradePortalEnabled } from "@/lib/auth/server";
import { getAdminRequest,readPrivateFloor } from "@/lib/concierge/request-store";
import { getAdminStockAssessment,verifiedStockEnabled } from "@/lib/concierge/stock-store";
import { validRequestId,moneyToCents } from "@/lib/concierge/request-model";
import { evaluatePrivateLot,type PrivateFloorRule } from "@/lib/concierge/offer-assessment";
export const dynamic="force-dynamic";
const reply=(data:object,status:number)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
  if(request.headers.get("origin")!==(process.env.POYKEE_TRADE_ORIGIN||new URL(request.url).origin))return reply({error:"Invalid request origin."},403);
  const actor=await getActor();
  if(actor?.role!=="admin")return reply({error:"Administrator required."},403);
  if(!tradePortalEnabled()||!verifiedStockEnabled())return reply({error:"Enable verified stock before checking an offer."},503);
  try{
    if(Number(request.headers.get("content-length"))>4096)return reply({error:"Invalid input."},400);
    const raw=await request.text();
    if(raw.length>4096)return reply({error:"Invalid input."},400);
    const input=JSON.parse(raw);
    if(!input||typeof input!=="object"||Array.isArray(input)||!Object.keys(input).every(key=>["id","amount","currency","excludesShippingAndTaxes"].includes(key))||
      !validRequestId(input.id)||typeof input.amount!=="string"||moneyToCents(input.amount)===null||
      !["USD","EUR"].includes(input.currency)||typeof input.excludesShippingAndTaxes!=="boolean")return reply({error:"Invalid input."},400);
    const record=await getAdminRequest(input.id);
    if(!record)return reply({error:"Enquiry unavailable."},404);
    const ids=record.request.items.map(item=>item.id);
    const stock=await getAdminStockAssessment();
    const floors=(await Promise.all(ids.map(readPrivateFloor))).filter((floor):floor is PrivateFloorRule&{updated_at:string}=>floor!==null);
    const review=evaluatePrivateLot({ids,amount:input.amount,currency:input.currency,excludesShippingAndTaxes:input.excludesShippingAndTaxes},stock,floors,new Date());
    // No write, reservation, approval or delivery; no private floors in the response.
    return reply(review,200);
  }catch{return reply({error:"Unable to check the current stock or private rules."},503);}
}
