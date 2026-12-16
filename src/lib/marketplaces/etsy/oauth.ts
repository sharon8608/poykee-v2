import { randomBytes, createHash, createCipheriv } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

export const SCOPES = "listings_r listings_w shops_r";

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export async function isAdmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return !error && !!user?.email &&
    user.email.toLowerCase() === env("POYKEE_ADMIN_EMAIL").trim().toLowerCase();
}

export function createPKCE() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256")
    .update(verifier)
    .digest("base64url");
  const state = randomBytes(32).toString("base64url");
  return { verifier, challenge, state };
}

export function encryptToken(token: string) {
  const key = Buffer.from(env("MARKETPLACE_ENCRYPTION_KEY"), "base64");
  if (key.length !== 32) throw new Error("Invalid encryption key");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final()
  ]);
  return [
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64")
  ].join(".");
}
