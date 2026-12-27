import "server-only";
import {previewLocked} from "@/lib/preview-safety";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { actorFromVerifiedUser, type Actor } from "./roles";

export const getActor = cache(async (): Promise<Actor | null> => {
  if(previewLocked())return null;
  try {
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error) return null;
    return actorFromVerifiedUser(data.user, {
      adminIds: process.env.POYKEE_ADMIN_USER_IDS,
      adminEmail: process.env.POYKEE_ADMIN_EMAIL,
    });
  } catch {
    return null;
  }
});
export async function requireAdmin(): Promise<Actor> {
  const actor = await getActor();
  if (!actor || actor.role !== "admin") redirect("/poykee-admin/login?denied=1");
  return actor;
}
export function tradePortalEnabled() {
  return process.env.POYKEE_TRADE_PORTAL_ENABLED === "true";
}
export function tradeWritesEnabled() {
  return !previewLocked() && tradePortalEnabled() && process.env.POYKEE_TRADE_WRITES_ENABLED === "true";
}
export async function requireTrade(): Promise<Actor> {
  if (!tradePortalEnabled()) redirect("/trade");
  const actor = await getActor();
  if (!actor || actor.role !== "trade") redirect("/trade/login?denied=1");
  return actor;
}
