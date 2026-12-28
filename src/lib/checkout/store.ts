import "server-only";
import {createClient} from "@supabase/supabase-js";
import {requireAdmin} from "@/lib/auth/server";
import {getAdminSupabase} from "@/lib/supabase";
import {negotiationActor} from "@/lib/concierge/negotiation-store";
import {validRequestId} from "@/lib/concierge/request-model";
import {catalogueCheckoutEnabled,negotiatedCheckoutEnabled} from "./flags";
import {paypalConfig} from "./payment-config";
import {bankAvailable} from "./bank-store";
import {canRevealBankInstructions} from "./bank-model";
import {parseBank,paymentMethodAllowed,totalCents,type CheckoutInput,type Order,type DeliveryAddress,type Currency} from "./model";
import {paypalClient} from "./paypal-server";
const ORDERS="poykee_orders",DELIVERY="poykee_order_delivery";
const FIELDS="id,session_id,item_names,profile,currency,artwork_cents,shipping_cents,tax_cents,total_cents,status,method,delivery,expires_at,created_at,paid_at";
type PrivateOrder=Order&{owner_id:string;paypal_order_id:string|null;payment_reference:string|null;received_cents:number|null};
type DeliveryRecord={delivery:DeliveryAddress;revision:number};
type Result={code:string;id?:string;status?:string;provider_id?:string};
function db(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
  if(!url||!key)throw new Error("Checkout unavailable");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
}
function safe(data:unknown):Result{
  if(!data||typeof data!=="object")return {code:"unavailable"};
  const r=data as Record<string,unknown>,code=String(r.code);
  if(!["ok","existing","not_found","invalid","forbidden","conflict","stock_conflict","amount_mismatch","reconcile"].includes(code))return {code:"unavailable"};
  return {code,...(validRequestId(r.id)?{id:r.id}:{}),...(typeof r.status==="string"?{status:r.status}:{}),...(typeof r.provider_id==="string"?{provider_id:r.provider_id}:{})};
}
async function buyerOrder(owner:string,profile:string,id:string){
  const r=await db().from(ORDERS).select(FIELDS+",owner_id,paypal_order_id,payment_reference,received_cents").eq("id",id).eq("owner_id",owner).eq("profile",profile).maybeSingle();
  return r.error||!r.data?null:r.data as unknown as PrivateOrder;
}
export async function buyerCheckoutForSession(sessionId:string){
  const actor=await negotiationActor();if(!negotiatedCheckoutEnabled()||!actor||!validRequestId(sessionId))return null;
  try{
    const client=db();
    const [order,delivery]=await Promise.all([client.from(ORDERS).select(FIELDS).eq("session_id",sessionId).eq("owner_id",actor.id).eq("profile",actor.profile).maybeSingle(),client.from(DELIVERY).select("delivery,revision").eq("session_id",sessionId).eq("owner_id",actor.id).maybeSingle()]);
    if(order.error||delivery.error)return null;
    const record=order.data as unknown as Order|null;
    // General order reads never select or serialize bank details.
    return {order:record,delivery:delivery.data as unknown as DeliveryRecord|null,
      paypalClientId:paypalConfig()?.clientId??null,
      bankAvailable:record?.profile==="trade"&&await bankAvailable(record.currency)};
  }catch{return null;}
}
export async function adminCheckoutForSession(sessionId:string){
  await requireAdmin();if(!negotiatedCheckoutEnabled()||!validRequestId(sessionId))return null;
  try{
    const client=await getAdminSupabase();
    const [order,delivery]=await Promise.all([client.from(ORDERS).select(FIELDS+",owner_id,paypal_order_id,payment_reference,received_cents").eq("session_id",sessionId).maybeSingle(),client.from(DELIVERY).select("delivery,revision").eq("session_id",sessionId).maybeSingle()]);
    if(order.error||delivery.error)return null;
    return {order:order.data as unknown as PrivateOrder|null,delivery:delivery.data as unknown as DeliveryRecord|null};
  }catch{return null;}
}
export async function issueOrder(sessionId:string,revision:number,deliveryRevision:number,shipping:number,tax:number){
  const admin=await requireAdmin();
  if(!negotiatedCheckoutEnabled()||!validRequestId(sessionId)||![revision,deliveryRevision].every(n=>Number.isSafeInteger(n)&&n>0)||totalCents(1,shipping,tax)===null)return {code:"invalid"};
  try{
    const client=await getAdminSupabase();
    // Do not reserve a work if this buyer has no usable configured method.
    const session=await client.from("poykee_negotiations").select("profile,currency").eq("id",sessionId).maybeSingle();
    if(session.error||!session.data||(session.data.currency!=="USD"&&session.data.currency!=="EUR")||
      (!paypalConfig()&&!(session.data.profile==="trade"&&await bankAvailable(session.data.currency))))return {code:"unavailable"};
    const r=await client.rpc("poykee_issue_order",{p_admin:admin.id,p_session:sessionId,p_revision:revision,p_delivery_revision:deliveryRevision,p_shipping:shipping,p_tax:tax});
    return r.error?{code:"unavailable"}:safe(r.data);
  }catch{return {code:"unavailable"};}
}
export async function confirmBankTransfer(orderId:string,received:number,currency:Currency,reference:string){
  const admin=await requireAdmin();
  if(!negotiatedCheckoutEnabled()||!validRequestId(orderId)||!Number.isSafeInteger(received)||received<=0||
    (currency!=="USD"&&currency!=="EUR")||typeof reference!=="string"||!reference.trim()||reference.length>120||/[\x00-\x1f\x7f]/.test(reference))return {code:"invalid"};
  try{
    const client=await getAdminSupabase();
    const r=await client.rpc("poykee_record_payment",{p_actor:admin.id,p_order:orderId,p_method:"bank_transfer",p_provider_id:null,p_reference:reference.trim(),p_received:received,p_currency:currency});
    return r.error?{code:"unavailable"}:safe(r.data);
  }catch{return {code:"unavailable"};}
}
export async function cancelUnpaidOrder(orderId:string,bankConfirmed=false){
  const admin=await requireAdmin();
  if(!negotiatedCheckoutEnabled()||!validRequestId(orderId))return {code:"invalid"};
  try{const client=await getAdminSupabase();const r=await client.rpc("poykee_cancel_unpaid_order",{p_admin:admin.id,p_order:orderId,p_bank_confirmed:bankConfirmed});return r.error?{code:"unavailable"}:safe(r.data);}
  catch{return {code:"unavailable"};}
}
export async function checkoutAction(input:CheckoutInput):Promise<Result>{
  const actor=await negotiationActor();if(!negotiatedCheckoutEnabled()||!actor)return {code:"forbidden"};
  try{
    const client=db();
    if(input.action==="catalogue_purchase"){
      if(!catalogueCheckoutEnabled())return {code:"forbidden"};
      const r=await client.rpc("poykee_request_catalogue_purchase",{p_owner:actor.id,p_ids:input.ids,p_expected_cents:input.expectedCents});
      return r.error?{code:"unavailable"}:safe(r.data);
    }
    if(input.action==="delivery"){
      const r=await client.rpc("poykee_save_order_delivery",{p_owner:actor.id,p_session:input.sessionId,p_delivery:input.delivery});
      return r.error?{code:"unavailable"}:safe(r.data);
    }
    const order=await buyerOrder(actor.id,actor.profile,input.orderId);
    if(!order)return {code:"not_found"};
    const step=async(action:string,method:string|null=null,bank:object|null=null,providerId:string|null=null):Promise<Result>=>{
      const result=await client.rpc("poykee_order_step",{p_owner:actor.id,p_order:order.id,p_action:action,p_method:method,p_bank:bank,p_provider_id:providerId});
      return result.error?{code:"unavailable"}:safe(result.data);
    };
    if(input.action==="choose"){
      const bank=actor.profile==="trade"&&await bankAvailable(order.currency);
      if(!paymentMethodAllowed(actor.profile,input.method,!!bank,!!paypalConfig()))return {code:"forbidden"};
      return step("choose",input.method);
    }
    if(order.method!=="paypal"||!paypalConfig())return {code:"forbidden"};
    if(input.action==="paypal_create"){
      const begin=await step("create_begin");if(begin.code!=="ok")return begin;
      // The database pins the order ID. A repeated create never uses browser prices.
      if("provider_id" in begin&&begin.provider_id)return begin;
      const paypal=await paypalClient();
      const id=await paypal.create(order);
      const inspection=paypal.inspect(await paypal.details(id),order,id);
      if(inspection.kind!=="created"&&inspection.kind!=="approved"&&inspection.kind!=="completed")return {code:"reconcile"};
      return step("bind",null,null,id);
    }
    if(order.status==="paid"||order.status==="paid_review")return {code:"ok",status:order.status};
    if(!order.paypal_order_id)return {code:"conflict"};
    const paypal=await paypalClient(),id=order.paypal_order_id;
    let inspection=paypal.inspect(await paypal.details(id),order,id);
    // Always reconcile already-completed capture before attempting any charge.
    if(inspection.kind==="approved"){
      const begin=await step("capture_begin",null,null,id);if(begin.code!=="ok")return begin;
      try{await paypal.capture(order,id);}catch{/* provider may already have captured; check again */}
      inspection=paypal.inspect(await paypal.details(id),order,id);
    }
    if(inspection.kind!=="completed"||!inspection.captureId)return {code:"reconcile"};
    // Only a verified exact full capture enters paid state. No user-provided
    // amount, currency, payer identity, capture ID or provider order ID.
    const settled=await client.rpc("poykee_record_payment",{p_actor:actor.id,p_order:order.id,p_method:"paypal",p_provider_id:id,p_reference:inspection.captureId,p_received:order.total_cents,p_currency:order.currency});
    return settled.error?{code:"reconcile"}:safe(settled.data);
  }catch{return {code:"unavailable"};}
}

export async function reconcilePayPalOrder(orderId:string):Promise<Result>{
  await requireAdmin();
  if(!negotiatedCheckoutEnabled()||!validRequestId(orderId)||!paypalConfig())return {code:"invalid"};
  try{
    const client=await getAdminSupabase();
    const result=await client.from(ORDERS).select(FIELDS+",owner_id,paypal_order_id,payment_reference,received_cents").eq("id",orderId).maybeSingle();
    if(result.error||!result.data)return {code:"not_found"};
    const order=result.data as unknown as PrivateOrder;
    if(order.method!=="paypal"||!order.paypal_order_id)return {code:"invalid"};
    if(order.status==="paid"||order.status==="paid_review")return {code:"ok",status:order.status};
    const paypal=await paypalClient(),id=order.paypal_order_id;
    const inspection=paypal.inspect(await paypal.details(id),order,id);
    if(inspection.kind!=="completed"||!inspection.captureId)return {code:"reconcile"};
    const settled=await client.rpc("poykee_record_payment",{p_actor:order.owner_id,p_order:order.id,p_method:"paypal",p_provider_id:id,p_reference:inspection.captureId,p_received:order.total_cents,p_currency:order.currency});
    return settled.error?{code:"reconcile"}:safe(settled.data);
  }catch{return {code:"unavailable"};}
}
export async function adminOrderQueue(){
  await requireAdmin();if(!negotiatedCheckoutEnabled())return null;
  try{
    const client=await getAdminSupabase();
    const result=await client.from(ORDERS).select("id,session_id,profile,currency,total_cents,status,method,created_at,paid_at").order("created_at",{ascending:false}).limit(100);
    return result.error?null:result.data as unknown as Pick<Order,"id"|"session_id"|"profile"|"currency"|"total_cents"|"status"|"method"|"created_at"|"paid_at">[];
  }catch{return null;}
}

// Read an immutable order snapshot only following an explicit checkout request.
// Never query the account configuration or accept owner/profile values from the browser.
export async function buyerBankInstructions(orderId:unknown){
  if(!negotiatedCheckoutEnabled()||!validRequestId(orderId))return null;
  const actor=await negotiationActor();
  if(!actor||actor.profile!=="trade")return null;
  try{
    const result=await db().from(ORDERS).select("owner_id,profile,method,status,expires_at,bank_details")
      .eq("id",orderId).eq("owner_id",actor.id).eq("profile","trade").eq("method","bank_transfer")
      .eq("status","awaiting_transfer").gt("expires_at",new Date().toISOString()).maybeSingle();
    if(result.error||!result.data||!canRevealBankInstructions(actor,result.data))return null;
    return parseBank(result.data.bank_details);
  }catch{return null;}
}
