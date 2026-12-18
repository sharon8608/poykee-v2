import { createDecipheriv } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { env, encryptToken } from "./oauth";

function decryptToken(value: string) {
  const key = Buffer.from(
    env("MARKETPLACE_ENCRYPTION_KEY"), "base64"
  );

  const [iv, tag, encrypted] = value
    .split(".")
    .map(v => Buffer.from(v, "base64"));

  const decipher = createDecipheriv(
    "aes-256-gcm", key, iv
  );

  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]).toString("utf8");
}

function database() {
  return createClient(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("SUPABASE_SECRET_KEY"),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    }
  );
}

export async function getEtsyConnection() {
  const supabase = database();

  const { data, error } = await supabase
    .from("marketplace_connections")
    .select("*")
    .eq("provider", "etsy")
    .single();

  if (error || !data) {
    throw new Error("Etsy connection unavailable");
  }

  if (new Date(data.expires_at).getTime() >
      Date.now() + 120000) {
    return {
      accessToken: decryptToken(data.access_token),
      accountId: data.account_id
    };
  }

  const response = await fetch(
    "https://api.etsy.com/v3/public/oauth/token",
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: env("ETSY_API_KEY"),
        refresh_token: decryptToken(data.refresh_token)
      }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store"
    }
  );

  if (!response.ok) {
    throw new Error(
      `Etsy refresh failed: ${response.status}`
    );
  }

  const tokens = await response.json();

  if (
    typeof tokens.access_token !== "string" ||
    typeof tokens.refresh_token !== "string" ||
    !Number.isFinite(tokens.expires_in) ||
    tokens.expires_in <= 0
  ) {
    throw new Error("Invalid Etsy token response");
  }

  const { data: saved, error: saveError } = await supabase
    .from("marketplace_connections")
    .update({
      access_token: encryptToken(tokens.access_token),
      refresh_token: encryptToken(tokens.refresh_token),
      expires_at: new Date(
        Date.now() + tokens.expires_in * 1000
      ).toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq("provider", "etsy")
    .eq("refresh_token", data.refresh_token)
    .select("provider")
    .maybeSingle();

  if (saveError || !saved) {
    throw new Error("Etsy token storage conflict");
  }

  return {
    accessToken: tokens.access_token,
    accountId: data.account_id
  };
}

export async function etsyGet(path: string) {
  const connection = await getEtsyConnection();

  const response = await fetch(
    `https://api.etsy.com/v3/application${path}`,
    {
      headers: {
        "x-api-key":
          `${env("ETSY_API_KEY")}:${env("ETSY_SHARED_SECRET")}`,
        Authorization:
          `Bearer ${connection.accessToken}`
      },
      signal: AbortSignal.timeout(8000),
      cache: "no-store"
    }
  );

  if (!response.ok) {
    throw new Error(`Etsy API error: ${response.status}`);
  }

  return response.json();
}

export async function getEtsyShop() {
  const connection = await getEtsyConnection();

  if (!/^\d+$/.test(String(connection.accountId))) {
    throw new Error("Invalid Etsy account ID");
  }

  return etsyGet(
    `/users/${connection.accountId}/shops`
  );
}
