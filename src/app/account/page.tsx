import type { Metadata } from "next";
import Link from "next/link";
import { getCustomer,customerAccountsEnabled } from "@/lib/auth/customer";
import { getActor,tradePortalEnabled } from "@/lib/auth/server";
import { getT } from "@/lib/i18n/server";
import CustomerAccountForm from "@/components/CustomerAccountForm";
import CustomerSignOut from "@/components/CustomerSignOut";
import { TradeSelectionLink } from "@/components/TradeSelection";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My account",robots:{index:false,follow:false}};
export default async function AccountPage({searchParams}:{searchParams:Promise<{error?:string}>}){
  const t=await getT(),enabled=customerAccountsEnabled(),customer=await getCustomer();
  const actor=customer?await getActor():null, params=await searchParams;
  return <main className="min-h-[70vh] bg-neutral-50 px-4 py-9 sm:px-6 sm:py-16">
    <section className="mx-auto max-w-2xl border border-neutral-200 bg-white p-5 sm:p-10">
      <h1 className="text-4xl sm:text-5xl">{t("My account")}</h1>
      {!enabled?<div className="mt-5 space-y-4"><p className="text-neutral-600">{t("Customer accounts are not open yet. You can still browse the collection and contact us without an account.")}</p><Link href="/products" className="btn btn-primary">{t("Explore the collection")}</Link></div>:
      customer?<div className="mt-6 space-y-6"><div><p className="text-sm text-neutral-500">{t("Signed in as")}</p><p className="break-all font-medium">{customer.email}</p></div>
        <div className="grid gap-3 sm:grid-cols-2"><Link href="/products" className="btn btn-primary">{t("Explore the collection")}</Link><TradeSelectionLink className="btn btn-secondary" label={t("Review artwork selection")}/><Link href="/find" className="btn btn-secondary">{t("Find me an artwork")}</Link><Link href="/account/reset" className="btn btn-secondary">{t("Change password")}</Link></div>
        <p className="text-sm text-neutral-600">{t("Selections are saved on this device. Order history will appear when the new checkout is activated.")}</p>
        {actor?.role==="trade"&&tradePortalEnabled()&&<Link href="/trade/account" className="btn btn-primary">{t("My trade account")}</Link>}
        <CustomerSignOut/>
      </div>:<><p className="mt-3 text-neutral-600">{t("Sign in or create your personal Poykee account.")}</p>{params.error&&<p role="alert" className="mt-4 border p-3 text-sm">{t("The link is invalid or expired. Please try again.")}</p>}<CustomerAccountForm/></>}
      <div className="mt-8 border-t border-neutral-200 pt-5"><h2 className="text-xl">{t("Buying for a business?")}</h2><p className="mt-2 text-sm text-neutral-600">{t("Professional pricing and bank transfer require an approved trade account.")}</p><Link href="/trade" className="mt-3 inline-block text-sm underline underline-offset-4">{t("Trade enquiries")}</Link></div>
    </section>
  </main>;
}
