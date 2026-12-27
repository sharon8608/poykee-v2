import "server-only";
import {createClient} from "@supabase/supabase-js";
import {negotiatedCheckoutEnabled} from "./flags";
import {paypalConfig} from "./payment-config";
import {paypalClient} from "./paypal-server";
import {providerIdValid} from "./paypal-model";
import {parseCaptureNotice,reconcileCaptureNotice,type NoticeOrder,type NoticeResult} from "./webhook-model";
export function paypalWebhookEnabled(){
  return negotiatedCheckoutEnabled()&&process.env.POYKEE_PAYPAL_WEBHOOK_ENABLED==="true"&&providerIdValid(process.env.POYKEE_PAYPAL_WEBHOOK_ID)&&Boolean(paypalConfig());
}
// Provider-only notification handler. No buyer session or admin impersonation.
// The signature verification happens before any lookup or settlement; it
// uses the same mode/merchant config as checkout. This path never captures.
export async function processPayPalCaptureWebhook(event:unknown,headers:Headers):Promise<NoticeResult>{
  if(!paypalWebhookEnabled())return "retry";
  const webhookId=process.env.POYKEE_PAYPAL_WEBHOOK_ID!;
  const notice=parseCaptureNotice(event,headers,webhookId);
  if(notice==="ignored")return "ignored";
  if(!notice)return "invalid";
  try{
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
    if(!url||!key)return "retry";
    const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(a,b)=>fetch(a,{...b,cache:"no-store"})}});
    const paypal=await paypalClient();
    return reconcileCaptureNotice(notice,{
      verify:verification=>paypal.verifyWebhook(verification),
      lookup:async providerId=>{
        const result=await client.from("poykee_orders").select("id,owner_id,method,paypal_order_id,currency,total_cents,artwork_cents,shipping_cents,tax_cents,delivery").eq("paypal_order_id",providerId).maybeSingle();
        if(result.error)throw new Error("Payment lookup unavailable");
        return result.data as NoticeOrder|null;
      },
      inspect:async(order,providerId)=>paypal.inspect(await paypal.details(providerId),order,providerId),
      settle:async(order,captureId)=>{
        const result=await client.rpc("poykee_record_payment",{p_actor:order.owner_id,p_order:order.id,p_method:"paypal",p_provider_id:order.paypal_order_id,p_reference:captureId,p_received:order.total_cents,p_currency:order.currency});
        return !result.error&&result.data?.code==="ok";
      }
    });
  }catch{return "retry";}
}
