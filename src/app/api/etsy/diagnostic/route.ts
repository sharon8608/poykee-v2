import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/marketplaces/etsy/oauth";
import {
  etsyGet,
  getEtsyShop
} from "@/lib/marketplaces/etsy/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 403 }
      );
    }

    const shop = await getEtsyShop();

    const page = await etsyGet(
      `/shops/${shop.shop_id}/listings` +
      `?state=active&limit=1&includes=Images,Inventory`
    );

    const item = page.results?.[0];

    if (!item) {
      throw new Error("No listing found");
    }

    const detail = await etsyGet(
      `/listings/${item.listing_id}` +
      `?includes=Images,Inventory`
    );

    return NextResponse.json({
      version: "diagnostic-v1",
      listing_id: item.listing_id,
      grouped: {
        fields: Object.keys(item),
        images: item.images ?? null,
        skus: item.skus ?? null,
        views: item.views ?? null,
        favorites: item.num_favorers ?? null,
        inventory: item.inventory ?? null
      },
      individual: {
        fields: Object.keys(detail),
        images: detail.images ?? null,
        skus: detail.skus ?? null,
        views: detail.views ?? null,
        favorites: detail.num_favorers ?? null,
        inventory: detail.inventory ?? null
      }
    });

  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "";

    return NextResponse.json({
      error: /^Etsy (API error|refresh failed): \d{3}$/
        .test(message)
        ? message
        : "Diagnostic failed"
    }, { status: 502 });
  }
}
