import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/server";
import TradeLoginForm from "@/components/TradeLoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"Administration sign in",robots:{index:false,follow:false} };
export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const actor = await getActor();
  if (actor?.role === "admin") redirect("/poykee-admin");
  const denied = (await searchParams).denied === "1";
  return <main className="min-h-screen bg-[#f8f7f4] px-4 py-10 text-neutral-950 sm:px-6 sm:py-20">
    <div className="mx-auto max-w-md rounded-lg border border-[#c6d2c7] bg-white p-5 shadow-sm sm:p-8">
      <p className="text-xs uppercase tracking-[0.2em] text-[#496254]">Poykee</p>
      <h1 className="mt-3 text-3xl font-light">Administration</h1>
      <p className="mt-3 text-sm leading-6 text-neutral-600">Sign in with your authorized administrator account.</p>
      <TradeLoginForm mode="admin" key={denied?"denied":"login"} denied={denied}/>
    </div>
  </main>;
}
