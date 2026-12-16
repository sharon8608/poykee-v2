import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  env, isAdmin, createPKCE, SCOPES
} from "@/lib/marketplaces/etsy/oauth";

export const runtime = "nodejs";

export async function GET() {
  if (!(await isAdmin())) {
    return new NextResponse("Unauthorized", { status: 403 });
  }

  const { verifier, challenge, state } = createPKCE();
  const store = await cookies();

  const options = {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    maxAge: 600,
    path: "/api/etsy"
  };

  store.set("etsy_verifier", verifier, options);
  store.set("etsy_state", state, options);

  const url = new URL("https://www.etsy.com/oauth/connect");

  url.search = new URLSearchParams({
    response_type: "code",
    client_id: env("ETSY_API_KEY"),
    redirect_uri: env("ETSY_REDIRECT_URI"),
    scope: SCOPES,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
  }).toString();

  return NextResponse.redirect(url);
}
