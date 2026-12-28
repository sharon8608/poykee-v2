import {currencyValid,parseBank,type Currency,type BankInstructions} from "./model.ts";
export type BankAccount={currency:Currency;country:string;enabled:boolean;revision:number;details:BankInstructions;updated_at:string};
export type BankSummary={currency:Currency;country:string;enabled:boolean;revision:number;bank:string;beneficiary:string;maskedAccount:string;hasBankAddress:boolean;hasBeneficiaryAddress:boolean;updated_at:string};
export function maskAccount(account:string){const value=account.replace(/\s+/g,"");return "•••• "+value.slice(-4);}
export function bankSummary(row:BankAccount):BankSummary{
  return {currency:row.currency,country:row.country,enabled:row.enabled,revision:row.revision,bank:row.details.bank,beneficiary:row.details.beneficiary,maskedAccount:maskAccount(row.details.account),hasBankAddress:!!row.details.bank_address,hasBeneficiaryAddress:!!row.details.beneficiary_address,updated_at:row.updated_at};
}
export function parseBankSettings(value:unknown):{currency:Currency;country:string;revision:number;details:BankInstructions;enabled:boolean}|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(Object.keys(v).length!==5||!["currency","country","revision","details","enabled"].every(k=>Object.hasOwn(v,k))||
    !currencyValid(v.currency)||typeof v.country!=="string"||!/^[A-Z]{2}$/.test(v.country)||typeof v.enabled!=="boolean"||
    typeof v.revision!=="number"||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>1000000)return null;
  const details=parseBank(v.details);
  return details?{currency:v.currency,country:v.country,revision:v.revision,enabled:v.enabled,details}:null;
}

// A separate revisioned address update cannot replace the beneficiary or routing details.
export function parseBankAddressUpdate(value:unknown):{currency:Currency;revision:number;bankAddress:string;beneficiaryAddress:string|null}|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  const address=(a:unknown):a is string=>typeof a==="string"&&a.trim().length>0&&a.length<=300&&!/[\x00-\x1f\x7f]/.test(a);
  if(Object.keys(v).length!==4||!currencyValid(v.currency)||typeof v.revision!=="number"||!Number.isSafeInteger(v.revision)||v.revision<1||v.revision>1000000||
    !address(v.bankAddress)||(v.beneficiaryAddress!==null&&!address(v.beneficiaryAddress)))return null;
  return {currency:v.currency,revision:v.revision,bankAddress:v.bankAddress.trim(),beneficiaryAddress:v.beneficiaryAddress===null?null:v.beneficiaryAddress.trim()};
}
// Used by the private checkout reveal endpoint, not the catalogue or chat.
export function canRevealBankInstructions(actor:{id:string;profile:string}|null,order:{owner_id:string;profile:string;method:string|null;status:string;expires_at:string},now=Date.now()):boolean{
  return !!actor&&actor.profile==="trade"&&order.owner_id===actor.id&&order.profile==="trade"&&order.method==="bank_transfer"&&order.status==="awaiting_transfer"&&Date.parse(order.expires_at)>now;
}
