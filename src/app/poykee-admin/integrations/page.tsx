import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { env, isAdmin } from "@/lib/marketplaces/etsy/oauth";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  if (!(await isAdmin())) {
    redirect("/poykee-admin");
  }

  const supabase = createClient(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("SUPABASE_SECRET_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const { data, error } = await supabase
    .from("marketplace_connections")
    .select("provider, account_id, expires_at, updated_at")
    .eq("provider", "etsy")
    .maybeSingle();

  return (
    <main className="min-h-screen bg-neutral-50 p-8">
      <h1 className="mb-8 text-4xl font-light">
        Poykee Integrations
      </h1>

      <div className="max-w-xl rounded-xl border bg-white p-6">
        <h2 className="mb-4 text-2xl">Etsy</h2>

        <p className="mb-4">
          {error ? "Connection status unavailable" :
            data ? "Authorization saved" : "Not connected"}
        </p>

        {data && (
          <p className="mb-4 text-sm">
            Account ID: {data.account_id}
          </p>
        )}

        <a
          href="/api/etsy/connect"
          className="inline-block rounded bg-black px-6 py-3 text-white"
        >
          {data ? "Reconnect Etsy" : "Connect Etsy"}
        </a>

        {data && (
          <>
<form action="/api/etsy/sync"
                method="POST"
                className="mt-4">
            <button
              type="submit"
              className="rounded bg-black px-6 py-3 text-white"
            >
              Synchronize Etsy listings
            </button>
          </form>
        <form action="/api/etsy/enrich" method="POST">
          <button
            type="submit"
            className="rounded bg-blue-600 px-4 py-2 text-white"
          >
            Enrich Etsy listings
          </button>
        </form>
</>

        )}
      </div>

      <div className="mt-6 max-w-xl rounded-xl border bg-white p-6">
        <h2 className="mb-2 text-2xl">eBay</h2>
        <p>Awaiting developer approval</p>
      </div>

      <a href="/poykee-admin" className="mt-8 inline-block underline">
        Back to administration
      </a>
    </main>
  );
}
