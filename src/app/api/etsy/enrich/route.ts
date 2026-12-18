import { NextResponse } from "next/server";
import { isAdmin, env } from "@/lib/marketplaces/etsy/oauth";
import { enrichEtsyListings, getEtsyEnrichmentStatus } from "@/lib/marketplaces/etsy/enrich";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET() {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    return NextResponse.json({ success: true, ...(await getEtsyEnrichmentStatus()) });
  } catch {
    return NextResponse.json({ error: "Unable to read enrichment progress" }, { status: 502 });
  }
}

export async function POST(request: Request) {
  try {
    const allowedOrigins = new Set([
      "https://poykee.com",
      new URL(env("ETSY_REDIRECT_URI")).origin
    ]);
    if (!allowedOrigins.has(request.headers.get("origin") || "") || !(await isAdmin())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }
    let excluded: string[] = [];
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body = await request.json();
      if (Array.isArray(body?.exclude)) {
        if (body.exclude.length > 1000 || !body.exclude.every((id: unknown) =>
          typeof id === "string" && /^\d{1,20}$/.test(id))) {
          return NextResponse.json({ error: "Invalid listing exclusions" }, { status: 400 });
        }
        excluded = body.exclude;
      }
    }
    return NextResponse.json({ success: true, ...(await enrichEtsyListings(3, excluded)) });
  } catch {
    return NextResponse.json({ error: "Enrichment failed" }, { status: 502 });
  }
}
