import {validRequestId} from "../concierge/request-model.ts";
import {validProductId} from "../concierge/verified-stock.ts";
import {amountValid,MAX_CENTS} from "../concierge/negotiation-model.ts";
export type Currency="USD"|"EUR";
export type Method="paypal"|"bank_transfer";
export type OrderStatus="awaiting_method"|"awaiting_transfer"|"paypal_pending"|"paypal_creating"|"paypal_ready"|"paypal_capturing"|"paid"|"paid_review"|"cancelled";
export type DeliveryAddress={name:string;line1:string;line2:string;city:string;region:string;postal:string;country:string};
export type BankInstructions={beneficiary:string;bank:string;account:string;swift:string;routing:string;network?:string;account_type?:string;bank_address?:string;beneficiary_address?:string};
export type Order={id:string;session_id:string;item_names:string[];profile:"retail"|"trade";currency:Currency;artwork_cents:number;shipping_cents:number;tax_cents:number;total_cents:number;status:OrderStatus;method:Method|null;delivery:DeliveryAddress;expires_at:string;created_at:string;paid_at:string|null};
const obj=(a:unknown):a is Record<string,unknown>=>!!a&&typeof a==="object"&&!Array.isArray(a);
const exact=(a:Record<string,unknown>,keys:string[])=>Object.keys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k));
const bounded=(v:unknown,max:number,required=true):v is string=>typeof v==="string"&&v.length<=max&&(!required||v.trim().length>0)&&!/[\x00-\x1f\x7f]/.test(v);
export const currencyValid=(v:unknown):v is Currency=>v==="USD"||v==="EUR";
export function centsFromText(v:unknown):number|null{
  if(typeof v!=="string"||!/^\d{1,7}(?:\.\d{1,2})?$/.test(v))return null;
  const [whole,frac=""]=v.split(".");
  const n=Number(whole)*100+Number(frac.padEnd(2,"0"));
  return Number.isSafeInteger(n)&&n>=0&&n<=MAX_CENTS?n:null;
}
export function totalCents(artwork:number,shipping:number,tax:number):number|null{
  if(![artwork,shipping,tax].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_CENTS)||artwork<=0)return null;
  const total=artwork+shipping+tax;
  return total<=MAX_CENTS?total:null;
}
export const centsValue=(cents:number)=>(cents/100).toFixed(2);
export function paymentMethodAllowed(profile:string,method:unknown,bankConfigured:boolean,paypalConfigured:boolean){
  return (profile==="retail"||profile==="trade")&&((method==="paypal"&&paypalConfigured)||(method==="bank_transfer"&&profile==="trade"&&bankConfigured));
}
export function parseDelivery(v:unknown):DeliveryAddress|null{
  if(!obj(v)||!exact(v,["name","line1","line2","city","region","postal","country"])||
    !bounded(v.name,100)||!bounded(v.line1,150)||!bounded(v.line2,150,false)||!bounded(v.city,100)||!bounded(v.region,100,false)||!bounded(v.postal,30,false)||!bounded(v.country,2)||!(/^[A-Z]{2}$/).test(v.country))return null;
  return {name:v.name.trim(),line1:v.line1.trim(),line2:v.line2.trim(),city:v.city.trim(),region:v.region.trim(),postal:v.postal.trim(),country:v.country};
}
export function parseBank(v:unknown):BankInstructions|null{
  if(!obj(v)||!["beneficiary","bank","account","swift","routing"].every(k=>Object.hasOwn(v,k))||Object.keys(v).some(k=>!["beneficiary","bank","account","swift","routing","network","account_type","bank_address","beneficiary_address"].includes(k))||
    !bounded(v.beneficiary,120)||!bounded(v.bank,120)||!bounded(v.account,60)||!bounded(v.swift,11,false)||!bounded(v.routing,60,false)||
    !(/^[A-Z0-9 -]{4,60}$/i).test(v.account)||v.account.replace(/[ -]/g,"").length<4||(!v.swift.trim()&&!v.routing.trim()&&v.network!=="SEPA")||
    (v.swift!==""&&!(/^[A-Z0-9]{8}([A-Z0-9]{3})?$/i).test(v.swift))||
    (v.network!==undefined&&!(typeof v.network==="string"&&["ACH","SEPA","SWIFT","Other"].includes(v.network)))||
    (v.network==="ACH"&&!/^\d{9}$/.test(v.routing))||(v.network==="SWIFT"&&!v.swift)||
    (v.network==="SEPA"&&!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/i.test(v.account.replace(/ /g,"")))||
    (v.bank_address!==undefined&&!bounded(v.bank_address,300))||
    (v.beneficiary_address!==undefined&&!bounded(v.beneficiary_address,300))||
    (v.account_type!==undefined&&!(typeof v.account_type==="string"&&["Checking","Savings","Other"].includes(v.account_type))))return null;
  return {beneficiary:v.beneficiary.trim(),bank:v.bank.trim(),account:v.account.trim(),swift:v.swift.trim().toUpperCase(),routing:v.routing.trim(),...(typeof v.network==="string"?{network:v.network}:{}),...(typeof v.account_type==="string"?{account_type:v.account_type}:{}),...(typeof v.bank_address==="string"?{bank_address:v.bank_address.trim()}:{}),...(typeof v.beneficiary_address==="string"?{beneficiary_address:v.beneficiary_address.trim()}: {})};
}
export type CheckoutInput={action:"catalogue_purchase";ids:string[];expectedCents:number}|{action:"delivery";sessionId:string;delivery:DeliveryAddress}|{action:"choose";orderId:string;method:Method}|{action:"paypal_create"|"paypal_capture";orderId:string};
export function parseCheckoutInput(v:unknown):CheckoutInput|null{
  if(!obj(v))return null;
  if(v.action==="catalogue_purchase"&&exact(v,["action","ids","expectedCents"])&&Array.isArray(v.ids)&&v.ids.length>=1&&v.ids.length<=12&&v.ids.every(validProductId)&&new Set(v.ids).size===v.ids.length&&amountValid(v.expectedCents))
    return {action:"catalogue_purchase",ids:[...v.ids].sort(),expectedCents:v.expectedCents};
  if(v.action==="delivery"&&exact(v,["action","sessionId","delivery"])&&validRequestId(v.sessionId)){
    const delivery=parseDelivery(v.delivery);return delivery?{action:"delivery",sessionId:v.sessionId,delivery}:null;
  }
  if(v.action==="choose"&&exact(v,["action","orderId","method"])&&validRequestId(v.orderId)&&(v.method==="paypal"||v.method==="bank_transfer"))return {action:"choose",orderId:v.orderId,method:v.method};
  if((v.action==="paypal_create"||v.action==="paypal_capture")&&exact(v,["action","orderId"])&&validRequestId(v.orderId))return {action:v.action,orderId:v.orderId};
  return null;
}
export const ORDER_LABELS:Record<OrderStatus,string>={awaiting_method:"Payment available",awaiting_transfer:"Awaiting bank transfer",paypal_pending:"PayPal payment pending",paypal_creating:"PayPal checkout being prepared",paypal_ready:"PayPal checkout ready",paypal_capturing:"Payment verification pending",paid:"Payment received",paid_review:"Payment received — personal review required",cancelled:"Cancelled"};
