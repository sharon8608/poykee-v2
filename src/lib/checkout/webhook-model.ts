import {providerIdValid,type PaymentExpectation} from "./paypal-model.ts";
// Pure contract for PayPal capture notifications. The notification is only
// a hint until its signature and independently fetched order are verified.
type Json = Record<string,unknown>;
const obj=(v:unknown):Json|null=>v&&typeof v==="object"&&!Array.isArray(v)?v as Json:null;
export type WebhookVerification={auth_algo:string;cert_url:string;transmission_id:string;transmission_sig:string;transmission_time:string;webhook_id:string;webhook_event:Json};
export type CaptureNotice={orderId:string;captureId:string;verification:WebhookVerification};
export type NoticeOrder=PaymentExpectation&{owner_id:string;paypal_order_id:string;method:string};
export type NoticeResult="ignored"|"settled"|"invalid"|"retry";
export const WEBHOOK_MAX_BYTES=65536;
function certificateUrl(value:string){
  try{
    const u=new URL(value);
    return u.protocol==="https:"&&["api.paypal.com","api-m.paypal.com","api.sandbox.paypal.com","api-m.sandbox.paypal.com"].includes(u.hostname)&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/v1\/notifications\/certs\/[A-Za-z0-9_-]+$/.test(u.pathname);
  }catch{return false;}
}
export function parseCaptureNotice(event:unknown,headers:Headers,webhookId:string):CaptureNotice|"ignored"|null{
  const e=obj(event);
  if(!e||typeof e.event_type!=="string"||e.event_type.length>100)return null;
  // No refund, dispute, pending/declined or approval event can mark paid.
  if(e.event_type!=="PAYMENT.CAPTURE.COMPLETED")return "ignored";
  const resource=obj(e.resource),related=obj(obj(resource?.supplementary_data)?.related_ids);
  if(!providerIdValid(e.id)||!providerIdValid(resource?.id)||!providerIdValid(related?.order_id)||!providerIdValid(webhookId))return null;
  const auth_algo=headers.get("paypal-auth-algo")??"",cert_url=headers.get("paypal-cert-url")??"",
    transmission_id=headers.get("paypal-transmission-id")??"",transmission_sig=headers.get("paypal-transmission-sig")??"",
    transmission_time=headers.get("paypal-transmission-time")??"";
  if(!/^[A-Za-z0-9]{1,100}$/.test(auth_algo)||cert_url.length>500||!certificateUrl(cert_url)||
    !/^[A-Za-z0-9_-]{1,50}$/.test(transmission_id)||!/^[A-Za-z0-9+/=]{1,500}$/.test(transmission_sig)||
    transmission_time.length>50||!Number.isFinite(Date.parse(transmission_time)))return null;
  return {orderId:related.order_id,captureId:resource.id,verification:{auth_algo,cert_url,transmission_id,transmission_sig,transmission_time,webhook_id:webhookId,webhook_event:e}};
}
// Signature first. Never use amounts, merchant IDs or addresses from the event.
// Independent authenticated provider GET must match the immutable local order
// and the verified capture ID. Only idempotent SQL can mark a sale paid.
export async function reconcileCaptureNotice(notice:CaptureNotice,deps:{
  verify:(verification:WebhookVerification)=>Promise<boolean>;
  lookup:(providerOrderId:string)=>Promise<NoticeOrder|null>;
  inspect:(order:NoticeOrder,providerOrderId:string)=>Promise<{kind:string;captureId?:string}>;
  settle:(order:NoticeOrder,captureId:string)=>Promise<boolean>;
}):Promise<NoticeResult>{
  try{
    if(!await deps.verify(notice.verification))return "invalid";
    const order=await deps.lookup(notice.orderId);
    if(!order)return "ignored"; // e.g. a legacy order from another app flow
    if(order.method!=="paypal"||order.paypal_order_id!==notice.orderId)return "retry";
    const checked=await deps.inspect(order,notice.orderId);
    if(checked.kind!=="completed"||checked.captureId!==notice.captureId)return "retry";
    return await deps.settle(order,checked.captureId)?"settled":"retry";
  }catch{return "retry";}
}
