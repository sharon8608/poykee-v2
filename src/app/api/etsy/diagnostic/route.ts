import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/marketplaces/etsy/oauth";
import { etsyGet } from "@/lib/marketplaces/etsy/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 403 }
    );
  }

  const id = 1886376818;

  const paths = {
    details: `/listings/${id}`,
    images: `/listings/${id}/images`,
    inventory: `/listings/${id}/inventory`
  };

  const output: Record<string, unknown> = {};

  for (const [name, path] of Object.entries(paths)) {
    try {
      const data = await etsyGet(path);

      if (name === "details") {
        output[name] = {
          success: true,
          title: data.title,
          views: data.views ?? null,
          favorites: data.num_favorers ?? null,
          skus: data.skus ?? null,
          created: data.original_creation_timestamp ?? null
        };
      } else if (name === "images") {
        output[name] = {
          success: true,
          count: data.results?.length ?? 0
        };
      } else {
        output[name] = {
          success: true,
          skus: (data.products || [])
            .filter((p: { is_deleted?: boolean }) => !p.is_deleted)
            .map((p: { sku?: string }) => p.sku)
            .filter(Boolean)
        };
      }
    } catch (error) {
      output[name] = {
        success: false,
        error: error instanceof Error &&
          /^Etsy (API error|refresh failed): \d{3}$/.test(error.message)
          ? error.message
          : "Request failed"
      };
    }
  }

  return NextResponse.json(output);
}
