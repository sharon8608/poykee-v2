import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor, tradePortalEnabled } from "@/lib/auth/server";
import TradeLoginForm from "@/components/TradeLoginForm";
export const metadata: Metadata = { title: "Trade sign in", robots: { index:false, follow:false } };
export const dynamic = "force-dynamic";
export default async function TradeLogin({searchParams}: {searchParams: Promise<{denied?: string}>}) {
  const t=await getT();
  if (!tradePortalEnabled()) redirect("/trade");
  const actor = await getActor();
  if (actor?.role === "trade") redirect("/trade/account");
  const denied = (await searchParams).denied === "1";
  return <main className="min-h-screen bg-[#fafafa] px-4 py-10 text-neutral-950 sm:px-6 sm:py-20">
    <div className="mx-auto max-w-md rounded-lg border border-[#d6d6d6] bg-white p-5 shadow-sm sm:p-8">
      <p className="text-xs uppercase tracking-[0.2em] text-[#454545]">{t("Poykee · Trade")}</p>
      <h1 className="mt-3 text-3xl font-light">{t("Your trade account")}</h1>
      <p className="mt-3 text-sm leading-6 text-neutral-600">{t("Sign in using your approved professional account. Membership is by invitation; there is no public registration.")}</p>
      <TradeLoginForm key={denied?"denied":"login"} denied={denied} />
      <p className="mt-6 text-sm leading-6 text-neutral-600">{t("Not yet invited?")} <Link href="/trade" className="underline">{t("Prepare a trade enquiry")}</Link> {t("or")} <Link href="/contact" className="underline">{t("contact Poykee")}</Link>.</p>
    </div>
  </main>;
}
