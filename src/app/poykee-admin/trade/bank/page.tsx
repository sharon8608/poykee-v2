import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {requireAdmin} from "@/lib/auth/server";
import {adminBankSummaries,bankSettingsEnabled,saveBankSettings,disableBankAccount,updateBankAddresses} from "@/lib/checkout/bank-store";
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
    else if(form.get("action")==="addresses")ok=await updateBankAddresses({currency,revision,bankAddress:String(form.get("bank_address")??"").trim(),beneficiaryAddress:String(form.get("beneficiary_address")??"").trim()||null});
    else if(form.get("action")==="replace")ok=await saveBankSettings({currency,revision,country:String(form.get("country")??"").trim().toUpperCase(),enabled:form.get("enabled")==="on",
      details:{...Object.fromEntries(["beneficiary","bank","account","swift","routing","bank_address"].map(k=>[k,String(form.get(k)??"").trim()])),...(String(form.get("beneficiary_address")??"").trim()?{beneficiary_address:String(form.get("beneficiary_address")).trim()}:{}),...(form.get("network")?{network:String(form.get("network"))}:{}),...(form.get("account_type")?{account_type:String(form.get("account_type"))}:{})}});
  }
  redirect("/poykee-admin/trade/bank?result="+(ok?"saved":"error"));
}
const field="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base";
function Settings({currency,current,canEnable}:{currency:Currency;current?:BankSummary;canEnable:boolean}){
  return <section className="min-w-0 rounded border border-neutral-200 bg-white p-4 sm:p-6">
    <h2 className="text-xl font-medium">{currency} · compte de réception</h2>
    {current?<div className="mt-3 rounded bg-neutral-50 p-3 text-sm"><p className="font-medium">{current.enabled?"Enabled":"Disabled"} · {current.country}</p><p className="mt-1 break-words">{current.beneficiary} · {current.bank}</p><p>{current.maskedAccount}</p><p className="mt-1 text-xs text-neutral-600">Revision {current.revision} · {current.updated_at.slice(0,10)}</p></div>:<p className="mt-3 text-sm text-neutral-600">Aucun compte enregistré en {currency}.</p>}
    {current&&<form action={update} className="mt-5 space-y-3 rounded border border-neutral-200 p-4" autoComplete="off">
      <input type="hidden" name="action" value="addresses"/><input type="hidden" name="currency" value={currency}/><input type="hidden" name="revision" value={current.revision}/>
      <h3 className="font-medium">Ajouter / modifier les adresses</h3>
      <p className="text-xs text-neutral-600">{current.hasBankAddress?"Adresse bancaire enregistrée.":"Adresse bancaire manquante."} Les numéros, codes et bénéficiaire déjà enregistrés ne seront pas modifiés.</p>
      <label className="block text-sm font-medium">Adresse complète de la banque<input name="bank_address" required maxLength={300} className={field} placeholder="Rue, ville, code postal, pays"/></label>
      <label className="block text-sm font-medium">Adresse du bénéficiaire (si exigée par Payoneer)<input name="beneficiary_address" maxLength={300} className={field} placeholder={current.hasBeneficiaryAddress?"Déjà enregistrée · vide = conserver":"Facultatif"}/></label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" required className="size-5 shrink-0"/>J’ai vérifié ces adresses dans Payoneer.</label>
      <button className="min-h-12 w-full rounded bg-[#171717] px-4 font-medium text-white">Enregistrer les adresses uniquement</button>
    </form>}
    <form action={update} className="mt-5 space-y-3" autoComplete="off">
      <input type="hidden" name="action" value="replace"/><input type="hidden" name="currency" value={currency}/><input type="hidden" name="revision" value={current?.revision??0}/>
      <h3 className="font-medium">{current?"Remplacer les coordonnées":"Configurer le compte"}</h3>
      <p className="text-xs leading-5 text-neutral-600">Enter all details again. Existing account numbers are never placed into this form. Existing payment requests keep their original instructions.</p>
      <label className="block text-sm font-medium">Pays bancaire (code ISO) · indiqué par Payoneer<input name="country" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" placeholder={currency==="USD"?"US":"Pays indiqué par Payoneer (ex. DE)"} defaultValue={current?.country??""} className={field+" uppercase"}/></label>
      <label className="block text-sm font-medium">Bénéficiaire exact<input name="beneficiary" required maxLength={120} className={field}/></label>
      <label className="block text-sm font-medium">Nom de la banque<input name="bank" required maxLength={120} className={field}/></label>
      <label className="block text-sm font-medium">Adresse complète de la banque<input name="bank_address" required maxLength={300} className={field} placeholder="Rue, ville, code postal, pays"/></label>
      <label className="block text-sm font-medium">Adresse du bénéficiaire (si exigée par Payoneer)<input name="beneficiary_address" maxLength={300} className={field}/></label>
      <label className="block text-sm font-medium">IBAN / numéro de compte<input name="account" required maxLength={60} className={field} spellCheck={false}/></label>
      <label className="block text-sm font-medium">SWIFT / BIC (si fourni)<input name="swift" maxLength={11} className={field} spellCheck={false}/></label>
      <label className="block text-sm font-medium">Routing ABA / code bancaire (si fourni)<input name="routing" maxLength={60} placeholder={currency==="USD"?"ABA routing number (ACH)":"Code bancaire local, si indiqué"} className={field} spellCheck={false}/></label>
      <label className="block text-sm font-medium">Réseau autorisé (selon Payoneer)<select name="network" required className={field} defaultValue=""><option value="" disabled>Choisir selon le compte</option><option value="ACH">ACH · États-Unis</option><option value="SEPA">SEPA · Europe</option><option value="SWIFT">SWIFT · international</option><option value="Other">Autre virement bancaire</option></select></label>
      <label className="block text-sm font-medium">Type de compte (si indiqué)<select name="account_type" className={field} defaultValue=""><option value="">Non indiqué</option><option value="Checking">Checking / courant</option><option value="Savings">Savings / épargne</option><option value="Other">Autre</option></select></label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="enabled" defaultChecked={false} disabled={!canEnable} className="size-5 shrink-0"/>{canEnable?"Activer pour les paiements professionnels en "+currency:"Enregistrement privé uniquement : paiements désactivés."}</label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" required className="size-5 shrink-0"/>J’ai vérifié les coordonnées dans Payoneer ou auprès de la banque de réception, ainsi que les modes de virement autorisés.</label>
      <button className="min-h-12 w-full rounded bg-[#171717] px-4 font-medium text-white">Enregistrer les coordonnées</button>
    </form>
    {current?.enabled&&<form action={update} className="mt-5 space-y-2 border-t border-neutral-200 pt-4"><input type="hidden" name="action" value="disable"/><input type="hidden" name="currency" value={currency}/><input type="hidden" name="revision" value={current.revision}/><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" required className="size-5 shrink-0"/>Disable this account for new orders.</label><button className="min-h-11 w-full rounded border border-neutral-300 px-4 text-sm font-medium">Disable bank transfer</button></form>}
  </section>;
}
export default async function BankPage({searchParams}:{searchParams:Promise<{result?:string}>}){
  await requireAdmin();
  const enabled=bankSettingsEnabled(),rows=await adminBankSummaries(),result=(await searchParams).result;
  return <main className="min-h-screen bg-[#fafafa] px-4 py-8 text-neutral-950 sm:px-6"><div className="mx-auto max-w-5xl">
    <Link href="/poykee-admin/trade" className="inline-flex min-h-11 items-center text-sm underline">← Trade administration</Link>
    <h1 className="mt-3 text-3xl font-light sm:text-4xl">Comptes de réception · Payoneer / banque</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Renseigne séparément tes comptes de réception USD et EUR. Copie le bénéficiaire, le nom de banque, le pays bancaire, le numéro de compte ou IBAN et les codes exacts affichés dans Payoneer. Ne saisis ni identifiant de connexion ni mot de passe.</p>
    {result&&<p role="status" className="mt-4 rounded border bg-white p-4 text-sm">{result==="saved"?"Coordonnées enregistrées. Les instructions des commandes existantes restent inchangées.":"Enregistrement impossible. Vérifie les champs, la confirmation et actualise la page."}</p>}
    {!enabled&&<p className="mt-5 rounded border bg-neutral-100 p-4 text-sm">Les virements clients restent désactivés. Tu peux préparer les coordonnées en privé dès que la table de configuration est prête.</p>}{rows===null?<p role="alert" className="mt-5 rounded border bg-white p-4">Configuration privée indisponible. Aucun compte de secours ou paiement activé.</p>:<div className="mt-6 grid gap-5 lg:grid-cols-2">{(["USD","EUR"] as const).map(currency=><Settings key={currency} currency={currency} current={rows.find(row=>row.currency===currency)} canEnable={enabled}/>)}</div>}
  </div></main>;
}
