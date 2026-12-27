// Accept only a user obtained from Supabase auth.getUser(), never user-supplied
// session claims or user_metadata. The administrator allowlist takes priority.
export type Role = "admin" | "trade" | "buyer";
export type Actor = { id: string; email: string; role: Role };
export type VerifiedUser = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  app_metadata?: Record<string, unknown>;
};
export type RoleConfig = { adminIds?: string; adminEmail?: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function actorFromVerifiedUser(user: VerifiedUser | null | undefined, config: RoleConfig): Actor | null {
  if (!user || !uuid.test(user.id) || !user.email || !user.email_confirmed_at) return null;
  const email = user.email.trim().toLowerCase();
  if (!email) return null;
  const rawIds = config.adminIds?.trim() || "";
  const ids = rawIds.split(",").map(id => id.trim().toLowerCase()).filter(Boolean);
  // If IDs were configured, a typo fails closed rather than falling back to email.
  const admin = rawIds
    ? ids.every(id => uuid.test(id)) && ids.includes(user.id.toLowerCase())
    : Boolean(config.adminEmail?.trim() && email === config.adminEmail.trim().toLowerCase());
  if (admin) return { id: user.id, email, role: "admin" };
  if (user.app_metadata?.poykee_role === "trade" && user.app_metadata?.poykee_trade_active === true) {
    return { id: user.id, email, role: "trade" };
  }
  if (user.app_metadata?.poykee_role === "buyer" && user.app_metadata?.poykee_buyer_active === true) {
    return { id: user.id, email, role: "buyer" };
  }
  return null;
}
