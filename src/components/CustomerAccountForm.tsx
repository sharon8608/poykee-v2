"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useT } from "./LocaleProvider";
type Mode = "signin" | "signup" | "forgot" | "reset";
export default function CustomerAccountForm({ initialMode="signin" }: { initialMode?: Mode }) {
  const [mode,setMode]=useState<Mode>(initialMode), [email,setEmail]=useState(""), [password,setPassword]=useState(""), [busy,setBusy]=useState(false), [message,setMessage]=useState(""), [error,setError]=useState(false);
  const t=useT(),router=useRouter();
  function change(next:Mode){setMode(next);setPassword("");setMessage("");setError(false);}
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");setError(false);
    try{
      const auth=createClient().auth;
      const callback=new URL("/account/callback",window.location.origin).href;
      if(mode==="signin"){
        const {error}=await auth.signInWithPassword({email:email.trim(),password});
        if(error)throw error;
        router.replace("/account");router.refresh();
      }else if(mode==="signup"){
        const {data,error}=await auth.signUp({email:email.trim(),password,options:{emailRedirectTo:callback}});
        if(error)throw error;
        if(data.session){router.replace("/account");router.refresh();}
        else setMessage("Check your email for a confirmation link, then sign in.");
      }else if(mode==="forgot"){
        // Do not disclose whether a particular address has an account.
        await auth.resetPasswordForEmail(email.trim(),{redirectTo:callback+"?recovery=1"});
        setMessage("If an account exists for that address, a reset link will be sent.");
      }else{
        const {error}=await auth.updateUser({password});
        if(error)throw error;
        router.replace("/account");router.refresh();
      }
    }catch{
      setError(true);setMessage(mode==="signin"?"Unable to sign in. Please check your account details.":"Unable to complete the request. Please try again later.");
    }finally{setPassword("");setBusy(false);}
  }
  const headings:Record<Mode,string>={signin:"Sign in",signup:"Create an account",forgot:"Reset your password",reset:"Set a new password"};
  return <div>
    {initialMode!=="reset"&&<div className="mt-6 grid grid-cols-2 gap-1 border-b border-neutral-200" aria-label={t("Account options")}>
      <button type="button" disabled={busy} aria-pressed={mode==="signin"||mode==="forgot"} onClick={()=>change("signin")} className={"min-h-12 text-sm font-medium "+(mode==="signin"||mode==="forgot"?"border-b-2 border-black":"text-neutral-500")}>{t("Existing account")}</button>
      <button type="button" disabled={busy} aria-pressed={mode==="signup"} onClick={()=>change("signup")} className={"min-h-12 text-sm font-medium "+(mode==="signup"?"border-b-2 border-black":"text-neutral-500")}>{t("New account")}</button>
    </div>}
    <form onSubmit={submit} className="mt-5 space-y-4">
      <h2 className="text-2xl">{t(headings[mode])}</h2>
      {mode!=="reset"&&<label className="block text-sm font-medium">{t("Email address")}<input type="email" required autoComplete="email" maxLength={320} value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 min-h-12 w-full border border-neutral-300 px-3 text-base"/></label>}
      {mode!=="forgot"&&<label className="block text-sm font-medium">{t("Password")}<input type="password" required minLength={mode==="signin"?undefined:8} maxLength={128} autoComplete={mode==="signin"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 min-h-12 w-full border border-neutral-300 px-3 text-base"/></label>}
      {(mode==="signup"||mode==="reset")&&<p className="text-xs text-neutral-600">{t("Use at least 8 characters.")}</p>}
      {message&&<p role={error?"alert":"status"} className="border border-neutral-300 bg-neutral-50 p-3 text-sm">{t(message)}</p>}
      <button type="submit" className="btn btn-primary w-full disabled:opacity-50" disabled={busy}>{t(busy?"Please wait…":headings[mode])}</button>
      {mode==="signin"&&<button type="button" onClick={()=>change("forgot")} disabled={busy} className="text-sm underline underline-offset-4">{t("Forgot your password?")}</button>}
      {mode==="forgot"&&<button type="button" onClick={()=>change("signin")} disabled={busy} className="text-sm underline underline-offset-4">{t("Back to sign in")}</button>}
    </form>
  </div>;
}
