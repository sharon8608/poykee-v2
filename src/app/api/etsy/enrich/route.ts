import { NextResponse } from "next/server";
import { isAdmin, env } from "@/lib/marketplaces/etsy/oauth";
import { enrichEtsyListings } from "@/lib/marketplaces/etsy/enrich";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const allowedOrigins = new Set([
      "https://poykee.com",
      new URL(env("ETSY_REDIRECT_URI")).origin
    ]);

    if (
      !allowedOrigins.has(request.headers.get("origin") || "") ||
      !(await isAdmin())
    ) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 403 }
      );
    }

    const result = await enrichEtsyListings(3);

    return NextResponse.json({
      success: true,
      ...result
    });

  } catch {
    return NextResponse.json(
      { error: "Enrichment failed" },
      { status: 502 }
    );
  }
}
