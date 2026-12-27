// Pure reference model for the database transaction. Never import private data into client code.
import { moneyToCents,validRequestId } from "./request-model.ts";
import { validProductId } from "./verified-stock.ts";
export type NegotiationProfile="retail"|"trade";
export type NegotiationCurrency="USD"|"EUR";
export type NegotiationStatus="countered"|"review"|"quote"|"proceed"|"closed";
export type DealPolicy={profile:NegotiationProfile;enabled:boolean;auto_quote:boolean;single_bps:number[];lot_bps:number[];updated_at:string};
export type NegotiationSession={purchase_kind?:"negotiated"|"catalogue";id:string;item_ids:string[];profile:NegotiationProfile;currency:NegotiationCurrency;status:NegotiationStatus;revision:number;quote_cents:number|null;quote_expires_at:string|null;updated_at:string};
export type NegotiationTurn={sequence:number;offer_cents:number;reply:"countered"|"review"|"quote";counter_cents:number|null;created_at:string};
export type OfferInput={action:"offer";key:string;sessionId:string|null;revision:number;ids:string[];currency:NegotiationCurrency;offerCents:number};
export type ProceedInput={action:"proceed";sessionId:string;revision:number};
export const MAX_CENTS=100000000;
export const amountValid=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<=MAX_CENTS;
export function validSchedule(value:unknown):value is number[]{
  return Array.isArray(value)&&value.length>=1&&value.length<=3&&Array.from(value).every((n,i)=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=9000&&(i===0||n>value[i-1]));
}
export function parseDiscountSchedule(text:unknown):number[]|null{
  if(typeof text!=="string")return null;
  const pieces=text.split(",").map(s=>s.trim());
  if(!pieces.every(s=>/^\d{1,2}(?:\.\d{1,2})?$/.test(s)))return null;
  const bps=pieces.map(s=>Math.round(Number(s)*100));
  return validSchedule(bps)?bps:null;
}
const exact=(obj:Record<string,unknown>,keys:string[])=>Object.keys(obj).every(k=>keys.includes(k))&&keys.every(k=>Object.hasOwn(obj,k));
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
const validRevision=(v:unknown):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=10000;
export function validateNegotiationInput(value:unknown):OfferInput|ProceedInput|null{
  if(!object(value))return null;
  if(value.action==="proceed")return exact(value,["action","sessionId","revision"])&&validRequestId(value.sessionId)&&validRevision(value.revision)?{action:"proceed",sessionId:value.sessionId,revision:value.revision}:null;
  if(value.action!=="offer"||!exact(value,["action","key","sessionId","revision","ids","currency","amount","separate"])||
    !validRequestId(value.key)||!validRevision(value.revision)||
    (value.sessionId!==null&&!validRequestId(value.sessionId))||
    !Array.isArray(value.ids)||value.ids.length<1||value.ids.length>12||!value.ids.every(validProductId)||new Set(value.ids).size!==value.ids.length||
    (value.currency!=="USD"&&value.currency!=="EUR")||value.separate!==true||typeof value.amount!=="string")return null;
  if((value.sessionId===null&&value.revision!==0)||(value.sessionId!==null&&value.revision===0))return null;
  const cents=moneyToCents(value.amount);
  return cents===null?null:{action:"offer",key:value.key,sessionId:value.sessionId,revision:value.revision,ids:[...value.ids].sort(),currency:value.currency,offerCents:cents};
}
export type Decision={reply:"countered"|"review"|"quote";counterCents:number|null};
const manual:Decision={reply:"review",counterCents:null};
// Reference implementation mirrors the SQL authority: fixed public-price ladder,
// never floor-derived, optional provisional quote only, conservative rounding up to $5.
export function decideNegotiation(args:{currency:NegotiationCurrency;auto:boolean;autoQuote:boolean;fresh:boolean;unchanged:boolean;listCents:number;floorCents:number|null;offerCents:number;schedule:number[];round:number;previousCounter:number|null;quotaAvailable:boolean}):Decision{
  if(!args.auto||!args.fresh||!args.unchanged||!args.quotaAvailable||args.currency!=="USD"||
    !amountValid(args.listCents)||!amountValid(args.floorCents)||!amountValid(args.offerCents)||
    !validSchedule(args.schedule)||!Number.isInteger(args.round)||args.round<1||args.round>args.schedule.length+1)return manual;
  const next=args.round<=args.schedule.length;
  const raw=next?Math.ceil(args.listCents*(10000-args.schedule[args.round-1])/10000):args.previousCounter;
  if(raw===null||!amountValid(raw))return manual;
  const target=next?Math.min(args.listCents,Math.ceil(raw/500)*500):raw;
  if(target>args.listCents||target<args.floorCents||(args.previousCounter!==null&&target>args.previousCounter))return manual;
  if(args.offerCents>=target)return args.autoQuote&&args.offerCents<=args.listCents?{reply:"quote",counterCents:args.offerCents}:manual;
  return next?{reply:"countered",counterCents:target}:manual;
}
export const NEGOTIATION_LABELS:Record<NegotiationStatus,string>={countered:"Counter-proposal available",review:"Awaiting personal review",quote:"Provisional quote available",proceed:"Purchase request received",closed:"Closed"};
export function displayMoney(cents:number,currency:NegotiationCurrency){
  return new Intl.NumberFormat("en-US",{style:"currency",currency}).format(cents/100);
}
