import { createClient } from "@supabase/supabase-js";

// Do not initialize a database client during Next.js build-time module loading.
// Preview deployments may intentionally omit production credentials.
export function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase configuration unavailable");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
