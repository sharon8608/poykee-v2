import { createClient } from "@supabase/supabase-js";
import { env } from "./oauth";
import { etsyGet, getEtsyShop } from "./client";

type EtsyListing = {
  listing_id: number;
  title: string;
  description?: string;
  state?: string;
  quantity?: number;
  url?: string;
  skus?: string[];
  views?: number;
  num_favorers?: number;
  original_creation_timestamp?: number;
  last_modified_timestamp?: number;
  item_length?: number;
  item_width?: number;
  item_height?: number;
  item_dimensions_unit?: string;
  shop_section_id?: number;
  when_made?: string;
  who_made?: string;
  has_variations?: boolean;
  tags?: string[];
  materials?: string[];
  taxonomy_id?: number;
  price?: {
    amount: number;
    divisor: number;
    currency_code: string;
  };
  images?: {
    url_fullxfull?: string;
    url_570xN?: string;
  }[];
};

export async function syncEtsyListings() {
  const shop = await getEtsyShop();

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

  let offset = 0;
  let imported = 0;
  const limit = 100;

  while (true) {
    const page = await etsyGet(
      `/shops/${shop.shop_id}/listings` +
      `?state=active&limit=${limit}` +
      `&offset=${offset}&includes=Images`
    );

    if (!Array.isArray(page.results)) {
      throw new Error("Invalid Etsy listing response");
    }

    const listings: EtsyListing[] = page.results;

    if (!listings.length) break;

    // Preserve enrichment that the paginated Etsy response omits.
    const { data: previous, error: previousError } = await supabase
      .from("marketplace_listings")
      .select("listing_id,sku,image_urls,item_specifics")
      .eq("provider", "etsy")
      .eq("account_id", String(shop.shop_id))
      .in("listing_id", listings.map(item => String(item.listing_id)));
    if (previousError) throw new Error("Existing listing read failed");
    const existing = new Map((previous || []).map(row => [String(row.listing_id), row]));

    const rows = listings.map(item => {
      const saved = existing.get(String(item.listing_id));
      const oldSpecifics = saved?.item_specifics || {};
      const photos = Array.isArray(item.images) ? item.images
        .map(img => img.url_fullxfull || img.url_570xN).filter(Boolean) : [];
      const changed = item.last_modified_timestamp != null &&
        oldSpecifics.last_modified_timestamp != null &&
        item.last_modified_timestamp !== oldSpecifics.last_modified_timestamp;
      const details = {
        ...oldSpecifics,
        ...Object.fromEntries(Object.entries({
          tags: item.tags, materials: item.materials, taxonomy_id: item.taxonomy_id,
          views: item.views, favorites: item.num_favorers,
          original_creation_timestamp: item.original_creation_timestamp,
          last_modified_timestamp: item.last_modified_timestamp,
          shop_section_id: item.shop_section_id, when_made: item.when_made,
          who_made: item.who_made, has_variations: item.has_variations
        }).filter(([, value]) => value !== undefined && value !== null)),
        dimensions: {
          ...oldSpecifics.dimensions,
          ...Object.fromEntries(Object.entries({
            length: item.item_length, width: item.item_width,
            height: item.item_height, unit: item.item_dimensions_unit
          }).filter(([, value]) => value !== undefined && value !== null))
        }
      };
      if (changed) delete details.enriched_at;
      return {
      provider: "etsy",
      account_id: String(shop.shop_id),
      listing_id: String(item.listing_id),
      marketplace: "etsy.com",
      sku: item.skus?.filter(Boolean).join(", ") || saved?.sku || null,
      title: item.title,
      original_description: item.description || "",
      price: item.price?.divisor
        ? item.price.amount / item.price.divisor
        : null,
      currency: item.price?.currency_code || null,
      quantity: item.quantity ?? null,
      status: item.state || "active",
      listing_url: item.url || null,
      image_urls: photos.length ? photos : saved?.image_urls || [],
      item_specifics: details,
      last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
      };
    });

    const { error } = await supabase
      .from("marketplace_listings")
      .upsert(rows, {
        onConflict: "provider,account_id,listing_id"
      });

    if (error) {
      throw new Error("Listing storage failed");
    }

    imported += rows.length;
    offset += listings.length;

    if (listings.length < limit) break;
  }

  return {
    shop_name: shop.shop_name,
    imported,
    expected_active: shop.listing_active_count
  };
}
