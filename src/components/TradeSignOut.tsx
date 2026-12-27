"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
export default function TradeSignOut({destination="/trade/login"}:{destination?:"/trade/login"|"/negotiation"}={}) {
  const router = useRouter();
  const [error,setError] = useState(false);
  const [busy,setBusy] = useState(false);
  return <div>
    <button disabled={busy} type="button" className="min-h-11 rounded border border-[#344d40] px-4 text-sm font-medium" onClick={async () => {
      setBusy(true); setError(false);
      try {
        const result = await createClient().auth.signOut({ scope: "local" });
        if (result.error) throw result.error;
        router.replace(destination); router.refresh();
      } catch { setError(true); setBusy(false); }
    }}>Sign out</button>
    {error && <p role="alert" className="mt-1 text-sm text-red-700">Unable to sign out. Please retry.</p>}
  </div>;
}
