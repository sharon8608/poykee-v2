import { createClient } from "@supabase/supabase-js";
import { env } from "./oauth";
import { etsyGet } from "./client";

export async function enrichEtsyListings(limit = 15) {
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

  const { data: listings, error } = await supabase
    .from("marketplace_listings")
    .select("id,listing_id,sku,item_specifics")
    .eq("provider", "etsy")
    .eq("account_id", "41337360")
    .eq("status", "active")
    .is("item_specifics->>enriched_at", null)
    .order("id")
    .limit(limit);

  if (error) throw new Error("Database read failed");

  let enriched = 0;
  const failures: string[] = [];

  for (const listing of listings || []) {
    try {
      const id = listing.listing_id;

      const detail = await etsyGet(`/listings/${id}`);
      const images = await etsyGet(`/listings/${id}/images`);
      const inventory = await etsyGet(`/listings/${id}/inventory`);

      if (!Array.isArray(images.results) ||
          !Array.isArray(inventory.products)) {
        throw new Error("Invalid Etsy response");
      }

      const photos = images.results
        .sort((a: any, b: any) => a.rank - b.rank)
        .map((img: any) =>
          img.url_fullxfull || img.url_570xN
        )
        .filter(Boolean);

      const skus = [...new Set([
        ...(detail.skus || []),
        ...inventory.products
          .filter((p: any) => !p.is_deleted)
          .map((p: any) => p.sku)
      ].filter(Boolean))];

      const { error: updateError } = await supabase
        .from("marketplace_listings")
        .update({
          image_urls: photos,
          sku: skus.join(", ") || listing.sku || null,
          item_specifics: {
            ...listing.item_specifics,
            views: detail.views ?? null,
            favorites: detail.num_favorers ?? null,
            original_creation_timestamp:
              detail.original_creation_timestamp,
            last_modified_timestamp:
              detail.last_modified_timestamp,
            shop_section_id: detail.shop_section_id,
            taxonomy_id: detail.taxonomy_id,
            tags: detail.tags || [],
            materials: detail.materials || [],
            when_made: detail.when_made,
            who_made: detail.who_made,
            has_variations: detail.has_variations,
            dimensions: {
              length: detail.item_length,
              width: detail.item_width,
              height: detail.item_height,
              unit: detail.item_dimensions_unit
            },
            enriched_at: new Date().toISOString()
          },
          updated_at: new Date().toISOString()
        })
        .eq("id", listing.id);

      if (updateError) {
        throw new Error("Database update failed");
      }

      enriched++;

    } catch {
      failures.push(listing.listing_id);
    }
  }

  const { count, error: countError } = await supabase
    .from("marketplace_listings")
    .select("id", { count: "exact", head: true })
    .eq("provider", "etsy")
    .eq("account_id", "41337360")
    .eq("status", "active")
    .is("item_specifics->>enriched_at", null);

  if (countError) throw new Error("Database count failed");

  return {
    enriched,
    remaining: count,
    failures
  };
}
