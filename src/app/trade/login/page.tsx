import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor, tradePortalEnabled } from "@/lib/auth/server";
import TradeLoginForm from "@/components/TradeLoginForm";
export const metadata: Metadata = { title: "Trade sign in", robots: { index:false, follow:false } };
export const dynamic = "force-dynamic";
export default async function TradeLogin({searchParams}: {searchParams: Promise<{denied?: string}>}) {
  if (!tradePortalEnabled()) redirect("/trade");
  const actor = await getActor();
  if (actor?.role === "trade") redirect("/trade/account");
  const denied = (await searchParams).denied === "1";
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-10 text-neutral-950 sm:px-6 sm:py-20">
    <div className="mx-auto max-w-md rounded-lg border border-[#c6d2c7] bg-white p-5 shadow-sm sm:p-8">
      <p className="text-xs uppercase tracking-[0.2em] text-[#496254]">Poykee · Trade</p>
      <h1 className="mt-3 text-3xl font-light">Your trade account</h1>
      <p className="mt-3 text-sm leading-6 text-neutral-600">Sign in using your approved professional account. Membership is by invitation; there is no public registration.</p>
      <TradeLoginForm key={denied?"denied":"login"} denied={denied} />
      <p className="mt-6 text-sm leading-6 text-neutral-600">Not yet invited? <Link href="/trade" className="underline">Prepare a trade enquiry</Link> or <Link href="/contact" className="underline">contact Poykee</Link>.</p>
    </div>
  </main>;
}
