import "server-only";
import {previewLocked} from "../preview-safety";
import {createClient} from "@supabase/supabase-js";
import {requireAdmin} from "@/lib/auth/server";
import {getAdminSupabase} from "@/lib/supabase";
import {negotiatedCheckoutEnabled} from "./flags";
import {currencyValid,type Currency} from "./model";
import {bankSummary,parseBankSettings,parseBankAddressUpdate,type BankAccount,type BankSummary} from "./bank-model";
export function bankSettingsEnabled(){return !previewLocked()&&negotiatedCheckoutEnabled()&&process.env.POYKEE_BANK_SETTINGS_ENABLED==="true";}
function db(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
  if(!url||!key)throw new Error("Bank configuration unavailable");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(a,b)=>fetch(a,{...b,cache:"no-store"})}});
}
// Availability only. No account details leave the private configuration table.
// Actual instructions are copied transactionally into the specific order.
export async function bankAvailable(currency:Currency):Promise<boolean>{
  if(!bankSettingsEnabled()||!currencyValid(currency))return false;
  try{
    const result=await db().from("poykee_bank_accounts").select("enabled").eq("currency",currency).not("details->>bank_address","is",null).maybeSingle();
    return !result.error&&result.data?.enabled===true;
  }catch{return false;}
}
export async function adminBankSummaries():Promise<BankSummary[]|null>{
  await requireAdmin();
  if(previewLocked())return null;
  try{
    const client=await getAdminSupabase();
    const result=await client.from("poykee_bank_accounts").select("currency,country,enabled,revision,details,updated_at").order("currency");
    if(result.error)return null;
    return (result.data as unknown as BankAccount[]).map(bankSummary);
  }catch{return null;}
}
export async function saveBankSettings(value:unknown):Promise<boolean>{
  const actor=await requireAdmin(),input=parseBankSettings(value);
  if(previewLocked()||!input||!input.details.bank_address)return false;
  try{
    const client=await getAdminSupabase();
    const r=await client.rpc("poykee_save_bank_account",{p_admin:actor.id,p_currency:input.currency,p_country:input.country,p_revision:input.revision,p_details:input.details,p_enabled:bankSettingsEnabled()&&input.enabled});
    return !r.error&&r.data?.code==="ok";
  }catch{return false;}
}
export async function disableBankAccount(currency:unknown,revision:number):Promise<boolean>{
  const actor=await requireAdmin();
  if(previewLocked()||!currencyValid(currency)||!Number.isSafeInteger(revision)||revision<1)return false;
  try{
    const client=await getAdminSupabase();
    const r=await client.rpc("poykee_disable_bank_account",{p_admin:actor.id,p_currency:currency,p_revision:revision});
    return !r.error&&r.data?.code==="ok";
  }catch{return false;}
}

export async function updateBankAddresses(value:unknown):Promise<boolean>{
  const actor=await requireAdmin(),input=parseBankAddressUpdate(value);
  if(previewLocked()||!input)return false;
  try{
    const client=await getAdminSupabase();
    const r=await client.rpc("poykee_update_bank_addresses",{p_admin:actor.id,p_currency:input.currency,p_revision:input.revision,p_bank_address:input.bankAddress,p_beneficiary_address:input.beneficiaryAddress});
    return !r.error&&r.data?.code==="ok";
  }catch{return false;}
}
