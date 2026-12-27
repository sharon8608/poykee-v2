import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth/customer";
import { getT } from "@/lib/i18n/server";
import CustomerAccountForm from "@/components/CustomerAccountForm";
export const metadata:Metadata={title:"Change password",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
export default async function ResetPage(){
  if(!await getCustomer())redirect("/account");
  const t=await getT();
  return <main className="mx-auto max-w-md px-4 py-12"><h1 className="text-3xl">{t("Change password")}</h1><CustomerAccountForm initialMode="reset"/></main>;
}
