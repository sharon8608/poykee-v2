"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useT } from "./LocaleProvider";
export default function CustomerSignOut(){
  const router=useRouter(),t=useT(),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  async function signOut(){
    setBusy(true);setFailed(false);
    try{const {error}=await createClient().auth.signOut({scope:"local"});if(error)throw error;router.replace("/account");router.refresh();}
    catch{setFailed(true);}finally{setBusy(false);}
  }
  return <div><button className="btn btn-secondary" disabled={busy} type="button" onClick={signOut}>{t("Sign out")}</button>{failed&&<p role="alert" className="mt-2 text-sm">{t("Unable to complete the request. Please try again later.")}</p>}</div>;
}
