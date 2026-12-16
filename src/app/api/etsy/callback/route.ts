import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import {
  env, isAdmin, encryptToken, SCOPES
} from "@/lib/marketplaces/etsy/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    if (!(await isAdmin())) {
      return new NextResponse("Unauthorized", { status: 403 });
    }

    const store = await cookies();
    const verifier = store.get("etsy_verifier")?.value;
    const expectedState = store.get("etsy_state")?.value;

    const code = request.nextUrl.searchParams.get("code");
    const state = request.nextUrl.searchParams.get("state");

    for (const name of ["etsy_verifier", "etsy_state"]) {
      store.set(name, "", {
        path: "/api/etsy",
        maxAge: 0,
        secure: true,
        httpOnly: true,
        sameSite: "lax"
      });
    }

    if (!code || !state || !expectedState ||
        state !== expectedState || !verifier) {
      return new NextResponse("Invalid OAuth request", { status: 400 });
    }

    const response = await fetch(
      "https://api.etsy.com/v3/public/oauth/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: env("ETSY_API_KEY"),
          redirect_uri: env("ETSY_REDIRECT_URI"),
          code,
          code_verifier: verifier
        }),
        cache: "no-store"
      }
    );

    if (!response.ok) {
      return new NextResponse(
        `Etsy OAuth failed: ${response.status}`,
        { status: 502 }
      );
    }

    const tokens = await response.json();

    if (!tokens.access_token || !tokens.refresh_token ||
        !Number.isFinite(tokens.expires_in) ||
        tokens.expires_in <= 0) {
      return new NextResponse("Invalid token response", { status: 502 });
    }

    const supabase = createClient(
      env("NEXT_PUBLIC_SUPABASE_URL"),
      env("SUPABASE_SECRET_KEY"),
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    const { error } = await supabase
      .from("marketplace_connections")
      .upsert({
        provider: "etsy",
        account_id: tokens.access_token.split(".")[0],
        access_token: encryptToken(tokens.access_token),
        refresh_token: encryptToken(tokens.refresh_token),
        expires_at: new Date(
          Date.now() + tokens.expires_in * 1000
        ).toISOString(),
        scopes: tokens.scope || SCOPES,
        updated_at: new Date().toISOString()
      }, { onConflict: "provider" });

    if (error) {
      return new NextResponse("Database storage failed", { status: 500 });
    }

    return NextResponse.redirect(
      new URL(
        "/poykee-admin/integrations",
        env("ETSY_REDIRECT_URI")
      )
    );
  } catch {
    return new NextResponse(
      "Etsy connection failed",
      { status: 500 }
    );
  }
}
