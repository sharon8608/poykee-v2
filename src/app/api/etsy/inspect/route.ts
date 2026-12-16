import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/marketplaces/etsy/oauth";
import { etsyGet, getEtsyShop } from "@/lib/marketplaces/etsy/client";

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
      `/shops/${shop.shop_id}/listings?state=active&limit=1`
    );

    const listing = page.results?.[0];

    if (!listing) {
      throw new Error("No listing found");
    }

    const id = listing.listing_id;

    const [images, inventory] = await Promise.allSettled([
      etsyGet(`/listings/${id}/images`),
      etsyGet(`/listings/${id}/inventory`)
    ]);

    return NextResponse.json({
      listing_id: id,
      title: listing.title,
      listing_fields: Object.keys(listing),
      listing_sku: listing.sku ?? null,
      images: images.status === "fulfilled"
        ? images.value
        : { error: "Images unavailable" },
      inventory: inventory.status === "fulfilled"
        ? inventory.value
        : { error: "Inventory unavailable" }
    });

  } catch {
    return NextResponse.json(
      { error: "Etsy inspection failed" },
      { status: 502 }
    );
  }
}
