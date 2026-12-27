"use client";
import { useT } from "@/components/LocaleProvider";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function TradeLoginForm({ denied = false, mode = "trade" }: { denied?: boolean; mode?: "trade" | "admin" | "negotiation" }) {
  const t=useT();
  const router = useRouter();
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [loading,setLoading] = useState(false);
  const [message,setMessage] = useState(denied ? (mode === "admin" ? t("This account is not authorized for administration.") : mode === "negotiation" ? t("This account is not approved for offers.") : t("This account is not authorized for the trade portal. Please use an approved account.")) : "");
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true); setMessage("");
    try {
      const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
      setPassword("");
      if (error) { setMessage(t("Unable to sign in. Please check your account details.")); setLoading(false); return; }
      if(mode !== "negotiation") router.replace(mode === "admin" ? "/poykee-admin" : "/trade/account"); router.refresh(); setLoading(false);
    } catch { setPassword(""); setMessage(t("Sign-in is temporarily unavailable.")); setLoading(false); }
  }
  return <form onSubmit={login} className="mt-6 space-y-4">
    {message && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{message}</p>}
    <label className="block text-sm font-medium">{t("Email address")}
      <input type="email" autoComplete="username" required maxLength={320} value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base" />
    </label>
    <label className="block text-sm font-medium">{t("Password")}
      <input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 min-h-12 w-full rounded border border-neutral-300 px-3 text-base" />
    </label>
    <button disabled={loading} className="min-h-12 w-full rounded bg-[#171717] px-4 font-medium text-white disabled:opacity-60">{loading ? t("Signing in…") : t("Sign in")}</button>
  </form>;
}
