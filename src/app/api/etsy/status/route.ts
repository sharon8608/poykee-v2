import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/marketplaces/etsy/oauth";
import { getEtsyShop } from "@/lib/marketplaces/etsy/client";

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

    return NextResponse.json({
      connected: true,
      shop_id: shop.shop_id,
      shop_name: shop.shop_name,
      currency: shop.currency_code,
      active_listings: shop.listing_active_count,
      url: shop.url
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    const safeMessage =
      /^Etsy (API error|refresh failed): \d{3}$/.test(message)
        ? message
        : "Etsy connection test failed";

    return NextResponse.json(
      { connected: false, error: safeMessage },
      { status: 502 }
    );
  }
}
