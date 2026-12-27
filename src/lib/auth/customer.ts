import "server-only";
import { cache } from "react";
import { previewLocked } from "@/lib/preview-safety";
import { createClient } from "@/lib/supabase/server";
export function customerAccountsEnabled() {
  return !previewLocked() && process.env.POYKEE_CUSTOMER_ACCOUNTS_ENABLED === "true";
}
export const getCustomer = cache(async () => {
  if (!customerAccountsEnabled()) return null;
  try {
    const { data, error } = await (await createClient()).auth.getUser();
    const user = data.user;
    return !error && user?.email_confirmed_at && user.email ? { id:user.id,email:user.email } : null;
  } catch { return null; }
});
