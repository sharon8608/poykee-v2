import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {requireAdmin} from "@/lib/auth/server";
import {adminBankSummaries,bankSettingsEnabled,saveBankSettings,disableBankAccount} from "@/lib/checkout/bank-store";
import type {BankSummary} from "@/lib/checkout/bank-model";
import type {Currency} from "@/lib/checkout/model";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Bank transfer settings",robots:{index:false,follow:false}};
async function update(form:FormData){
  "use server";
  await requireAdmin();
  const currency=form.get("currency"),revision=Number(form.get("revision"));
  let ok=false;
  if(form.get("confirm")==="on"){
    if(form.get("action")==="disable")ok=await disableBankAccount(currency,revision);
    else if(form.get("action")==="replace")ok=await saveBankSettings({currency,revision,country:String(form.get("country")??"").trim().toUpperCase(),enabled:form.get("enabled")==="on",
      details:Object.fromEntries(["beneficiary","bank","account","swift","routing"].map(k=>[k,String(form.get(k)??"").trim()]))});
  }
  redirect("/poykee-admin/trade/bank?result="+(ok?"saved":"error"));
}
const field="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base";
function Settings({currency,current}:{currency:Currency;current?:BankSummary}){
  return <section className="min-w-0 rounded border border-neutral-200 bg-white p-4 sm:p-6">
    <h2 className="text-xl font-medium">{currency} bank transfers</h2>
    {current?<div className="mt-3 rounded bg-neutral-50 p-3 text-sm"><p className="font-medium">{current.enabled?"Enabled":"Disabled"} · {current.country}</p><p className="mt-1 break-words">{current.beneficiary} · {current.bank}</p><p>{current.maskedAccount}</p><p className="mt-1 text-xs text-neutral-600">Revision {current.revision} · {current.updated_at.slice(0,10)}</p></div>:<p className="mt-3 text-sm text-neutral-600">No account configured. Bank transfer unavailable in {currency}.</p>}
    <form action={update} className="mt-5 space-y-3" autoComplete="off">
      <input type="hidden" name="action" value="replace"/><input type="hidden" name="currency" value={currency}/><input type="hidden" name="revision" value={current?.revision??0}/>
      <h3 className="font-medium">{current?"Replace account details":"Configure account"}</h3>
      <p className="text-xs leading-5 text-neutral-600">Enter all details again. Existing account numbers are never placed into this form. Existing payment requests keep their original instructions.</p>
      <label className="block text-sm font-medium">Account country (ISO code)<input name="country" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" placeholder="FR or IL" defaultValue={current?.country??""} className={field+" uppercase"}/></label>
      <label className="block text-sm font-medium">Beneficiary<input name="beneficiary" required maxLength={120} className={field}/></label>
      <label className="block text-sm font-medium">Bank name<input name="bank" required maxLength={120} className={field}/></label>
      <label className="block text-sm font-medium">IBAN / account number<input name="account" required maxLength={60} className={field} spellCheck={false}/></label>
      <label className="block text-sm font-medium">SWIFT / BIC<input name="swift" maxLength={11} className={field} spellCheck={false}/></label>
      <label className="block text-sm font-medium">Routing / clearing code (if applicable)<input name="routing" maxLength={60} className={field} spellCheck={false}/></label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="enabled" defaultChecked={false} className="size-5 shrink-0"/>Enable for new professional payments in {currency}.</label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" required className="size-5 shrink-0"/>I verified these details with the beneficiary bank and approve them for customer payments.</label>
      <button className="min-h-12 w-full rounded bg-[#344d40] px-4 font-medium text-white">Save securely</button>
    </form>
    {current?.enabled&&<form action={update} className="mt-5 space-y-2 border-t border-neutral-200 pt-4"><input type="hidden" name="action" value="disable"/><input type="hidden" name="currency" value={currency}/><input type="hidden" name="revision" value={current.revision}/><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" required className="size-5 shrink-0"/>Disable this account for new orders.</label><button className="min-h-11 w-full rounded border border-neutral-300 px-4 text-sm font-medium">Disable bank transfer</button></form>}
  </section>;
}
export default async function BankPage({searchParams}:{searchParams:Promise<{result?:string}>}){
  await requireAdmin();
  const enabled=bankSettingsEnabled(),rows=enabled?await adminBankSummaries():null,result=(await searchParams).result;
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-8 text-neutral-950 sm:px-6"><div className="mx-auto max-w-5xl">
    <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← Trade administration</Link>
    <h1 className="mt-3 text-3xl font-light sm:text-4xl">Bank transfer settings</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Configure the correct account separately for dollars and euros. Only approved professionals who choose bank transfer on their own order receive payment instructions.</p>
    {result&&<p role="status" className="mt-4 rounded border bg-white p-4 text-sm">{result==="saved"?"Bank configuration saved. Previously issued instructions are unchanged.":"Unable to save. Check the account details, confirmation and latest revision."}</p>}
    {!enabled?<p className="mt-5 rounded border bg-white p-4 text-sm">Bank settings are disabled until the staging database is ready.</p>:rows===null?<p role="alert" className="mt-5 rounded border bg-white p-4">Bank settings unavailable. No fallback account will be used.</p>:<div className="mt-6 grid gap-5 lg:grid-cols-2">{(["USD","EUR"] as const).map(currency=><Settings key={currency} currency={currency} current={rows.find(row=>row.currency===currency)}/>)}</div>}
  </div></main>;
}
