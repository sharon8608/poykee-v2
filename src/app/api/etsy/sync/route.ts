import { NextRequest, NextResponse } from "next/server";
import { env, isAdmin } from "@/lib/marketplaces/etsy/oauth";
import { syncEtsyListings } from "@/lib/marketplaces/etsy/sync";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const origin = new URL(env("ETSY_REDIRECT_URI")).origin;

    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Admin session required" },
        { status: 403 }
      );
    }

    const allowedOrigins = new Set([
      origin,
      "https://poykee.com"
    ]);

    if (!allowedOrigins.has(request.headers.get("origin") || "")) {
      return NextResponse.json(
        {
          error: "Origin mismatch",
          received: request.headers.get("origin"),
          expected: origin
        },
        { status: 403 }
      );
    }

    const result = await syncEtsyListings();

    return NextResponse.json({
      success: true,
      ...result
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    return NextResponse.json({
      success: false,
      error: /^Etsy (API error|refresh failed): \d{3}$/.test(message)
        ? message
        : "Etsy synchronization failed"
    }, { status: 502 });
  }
}
