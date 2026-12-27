import {centsValue,type DeliveryAddress,type Currency} from "./model.ts";
export type PaymentExpectation={id:string;currency:Currency;total_cents:number;artwork_cents:number;shipping_cents:number;tax_cents:number;delivery:DeliveryAddress};
type JSONRecord=Record<string,unknown>;
const object=(v:unknown):v is JSONRecord=>!!v&&typeof v==="object"&&!Array.isArray(v);
const asObject=(v:unknown)=>object(v)?v:null;
export const providerIdValid=(v:unknown):v is string=>typeof v==="string"&&/^[A-Z0-9-]{1,64}$/i.test(v);
// Lossless compact encoding of an immutable UUID: bank references stay under
// 35 characters and never need to expose customer identity or payment data.
export function paymentReference(id:string){
  const hex=id.replace(/-/g,"");
  if(!/^[0-9a-fA-F]{32}$/.test(hex))throw new Error("Invalid order reference");
  return "POY-"+BigInt("0x"+hex).toString(36).padStart(25,"0").toUpperCase();
}
export function paypalCreatePayload(order:PaymentExpectation){
  const d=order.delivery;
  return {intent:"CAPTURE",purchase_units:[{
    reference_id:order.id,custom_id:order.id,invoice_id:paymentReference(order.id),description:"Poykee negotiated artwork purchase",
    amount:{currency_code:order.currency,value:centsValue(order.total_cents),breakdown:{item_total:{currency_code:order.currency,value:centsValue(order.artwork_cents)},shipping:{currency_code:order.currency,value:centsValue(order.shipping_cents)},tax_total:{currency_code:order.currency,value:centsValue(order.tax_cents)}}},
    shipping:{name:{full_name:d.name},address:{address_line_1:d.line1,...(d.line2?{address_line_2:d.line2}:{}),admin_area_2:d.city,...(d.region?{admin_area_1:d.region}:{}),...(d.postal?{postal_code:d.postal}:{}),country_code:d.country}}
  }],payment_source:{paypal:{experience_context:{shipping_preference:"SET_PROVIDED_ADDRESS",user_action:"PAY_NOW"}}}};
}
function amountMatches(value:unknown,order:PaymentExpectation){
  const a=asObject(value);
  // PayPal USD/EUR values are decimal strings, exact numeric equality by cents
  // (accept optional zero decimals, reject rounding/exponents/extra digits).
  if(!a||a.currency_code!==order.currency||typeof a.value!=="string"||!/^\d+(?:\.\d{1,2})?$/.test(a.value))return false;
  const [w,f=""]=a.value.split(".");
  return Number(w)*100+Number(f.padEnd(2,"0"))===order.total_cents;
}
function canonical(value:unknown){return typeof value==="string"?value.trim().replace(/\s+/g," ").toUpperCase():"";}
function shippingMatches(shipping:unknown,d:DeliveryAddress){
  const s=asObject(shipping),a=asObject(s?.address);
  if(!a)return false;
  return canonical(a.address_line_1)===canonical(d.line1)&&canonical(a.address_line_2)===canonical(d.line2)&&canonical(a.admin_area_2)===canonical(d.city)&&canonical(a.admin_area_1)===canonical(d.region)&&canonical(a.postal_code)===canonical(d.postal)&&canonical(a.country_code)===d.country;
}
export function inspectPayPalOrder(data:unknown,expected:PaymentExpectation,merchantId:string,expectedProviderId?:string):{kind:"created"|"approved"|"pending"|"completed"|"invalid";providerId?:string;captureId?:string}{
  const o=asObject(data);
  if(!o||!providerIdValid(o.id)||(expectedProviderId&&o.id!==expectedProviderId)||o.intent!=="CAPTURE"||!Array.isArray(o.purchase_units)||o.purchase_units.length!==1)return {kind:"invalid"};
  const u=asObject(o.purchase_units[0]);
  if(!u||u.reference_id!==expected.id||u.custom_id!==expected.id||u.invoice_id!==paymentReference(expected.id)||asObject(u.payee)?.merchant_id!==merchantId||!amountMatches(u.amount,expected)||!shippingMatches(u.shipping,expected.delivery))return {kind:"invalid"};
  const payments=asObject(u.payments);
  const captures=payments?.captures;
  if(captures!==undefined&&(!Array.isArray(captures)||captures.length>1))return {kind:"invalid"};
  if(Array.isArray(captures)&&captures.length===1){
    const c=asObject(captures[0]);
    if(!c||!providerIdValid(c.id)||!amountMatches(c.amount,expected)||c.final_capture!==true)return {kind:"invalid"};
    if(c.status==="COMPLETED"&&o.status==="COMPLETED")return {kind:"completed",providerId:o.id,captureId:c.id};
    return {kind:"pending",providerId:o.id};
  }
  if(o.status==="APPROVED")return {kind:"approved",providerId:o.id};
  if(o.status==="CREATED"||o.status==="PAYER_ACTION_REQUIRED"||o.status==="SAVED")return {kind:"created",providerId:o.id};
  return {kind:"pending",providerId:o.id};
}
