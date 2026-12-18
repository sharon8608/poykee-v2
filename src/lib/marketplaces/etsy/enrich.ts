import { createClient } from "@supabase/supabase-js";
import { env } from "./oauth";
import { etsyGet } from "./client";

const SHOP_ID = "41337360";

function database() {
  return createClient(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("SUPABASE_SECRET_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

export async function getEtsyEnrichmentStatus() {
  const supabase = database();
  const base = () => supabase.from("marketplace_listings")
    .select("id", { count: "exact", head: true })
    .eq("provider", "etsy").eq("account_id", SHOP_ID).eq("status", "active");
  const [total, remaining] = await Promise.all([
    base(), base().is("item_specifics->>enriched_at", null)
  ]);
  if (total.error || remaining.error || total.count === null || remaining.count === null) {
    throw new Error("Database count failed");
  }
  return { total: total.count, remaining: remaining.count };
}

type Failure = { listing_id: string; reason: string };
type EtsyImage = { rank?: number; url_fullxfull?: string; url_570xN?: string };
type EtsyInventoryProduct = { sku?: string; is_deleted?: boolean };

function safeReason(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/^Etsy (API error|refresh failed): \d{3}$/.test(message)) return message;
  if (["Database update failed", "Invalid Etsy response", "Etsy connection unavailable", "Etsy token storage conflict"].includes(message)) return message;
  if (error instanceof Error && error.name === "TimeoutError") return "Etsy request timed out";
  return "Unable to retrieve or save listing details";
}

export async function enrichEtsyListings(limit = 3, exclude: string[] = []) {
  const supabase = database();
  let query = supabase
    .from("marketplace_listings")
    .select("id,listing_id,sku,item_specifics")
    .eq("provider", "etsy")
    .eq("account_id", SHOP_ID)
    .eq("status", "active")
    .is("item_specifics->>enriched_at", null)
    .order("id");
  // Only numeric Etsy listing IDs can enter this PostgREST filter.
  const skipped = [...new Set(exclude.filter(id => /^\d{1,20}$/.test(id)))];
  if (skipped.length) query = query.not("listing_id", "in", `(${skipped.join(",")})`);
  const { data: listings, error } = await query.limit(Math.min(3, Math.max(1, limit)));
  if (error) throw new Error("Database read failed");

  const startedAt = Date.now();
  let enriched = 0;
  let paused = false;
  const failures: string[] = [];
  const failure_details: Failure[] = [];

  for (const listing of listings || []) {
    if (Date.now() - startedAt > 27000) break;
    const id = String(listing.listing_id);
    let stage = "listing";
    try {
      const detail = await etsyGet(`/listings/${id}`);
      stage = "images";
      const images = await etsyGet(`/listings/${id}/images`);
      stage = "inventory";
      const inventory = await etsyGet(`/listings/${id}/inventory`);

      if (!Array.isArray(images.results) || !Array.isArray(inventory.products)) {
        throw new Error("Invalid Etsy response");
      }

      const photos = (images.results as EtsyImage[])
        .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
        .map(img => img.url_fullxfull || img.url_570xN).filter(Boolean);
      const skus = [...new Set([
        ...(Array.isArray(detail.skus) ? detail.skus : []),
        ...(inventory.products as EtsyInventoryProduct[])
          .filter(p => !p.is_deleted).map(p => p.sku)
      ].filter((sku): sku is string => typeof sku === "string" && !!sku.trim()))];

      stage = "database";
      const { error: updateError } = await supabase.from("marketplace_listings")
        .update({
          image_urls: photos,
          sku: skus.join(", ") || listing.sku || null,
          item_specifics: {
            ...listing.item_specifics,
            views: detail.views ?? null,
            favorites: detail.num_favorers ?? null,
            original_creation_timestamp: detail.original_creation_timestamp,
            last_modified_timestamp: detail.last_modified_timestamp,
            shop_section_id: detail.shop_section_id,
            taxonomy_id: detail.taxonomy_id,
            tags: detail.tags || [],
            materials: detail.materials || [],
            when_made: detail.when_made,
            who_made: detail.who_made,
            has_variations: detail.has_variations,
            dimensions: {
              length: detail.item_length, width: detail.item_width,
              height: detail.item_height, unit: detail.item_dimensions_unit
            },
            enriched_at: new Date().toISOString()
          },
          updated_at: new Date().toISOString()
        })
        .eq("id", listing.id);
      if (updateError) throw new Error("Database update failed");
      enriched++;
    } catch (error) {
      const reason = safeReason(error);
      failures.push(id);
      failure_details.push({ listing_id: id, reason: `${stage}: ${reason}` });
      // Do not keep hitting Etsy if authorization or a rate limit fails.
      if (/429|refresh failed|connection unavailable|token storage conflict|API error: 401/.test(reason)) {
        paused = true;
        break;
      }
    }
  }

  return { enriched, ...(await getEtsyEnrichmentStatus()), failures, failure_details, paused };
}
