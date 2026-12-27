import {currencyValid,parseBank,type Currency,type BankInstructions} from "./model.ts";
export type BankAccount={currency:Currency;country:string;enabled:boolean;revision:number;details:BankInstructions;updated_at:string};
export type BankSummary={currency:Currency;country:string;enabled:boolean;revision:number;bank:string;beneficiary:string;maskedAccount:string;updated_at:string};
export function maskAccount(account:string){const value=account.replace(/\s+/g,"");return "•••• "+value.slice(-4);}
export function bankSummary(row:BankAccount):BankSummary{
  return {currency:row.currency,country:row.country,enabled:row.enabled,revision:row.revision,bank:row.details.bank,beneficiary:row.details.beneficiary,maskedAccount:maskAccount(row.details.account),updated_at:row.updated_at};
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
