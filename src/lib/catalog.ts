import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { getProducts, type Product } from "./products";
import { catalogQuality } from "./catalog-quality";

// Supabase is the source of truth for publication, stock, price and product IDs.
// The old CSV is used only to recover a matched work's extra photos and metadata.
type Row = {
  id: string; slug: string; title: string; description: string | null;
  price: number | null; image_url: string | null; category: string | null;
  inventory: number | null; published: boolean | null; sku: string | null;
};
const fields = "id,slug,title,description,price,image_url,category,inventory,published,sku";
const PAGE_SIZE = 500;

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Catalog unavailable");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) }
  });
}

function key(title: string, sku: string) {
  return JSON.stringify([title.trim().toLowerCase(), sku.trim().toLowerCase()]);
}

let legacyIndex: Map<string, Product | null> | undefined;
function legacyProducts(): Product[] {
  try { return getProducts(); }
  catch {
    // The historic CSV must never make the live database catalog unavailable.
    console.warn("Legacy photo catalog unavailable");
    return [];
  }
}
function legacyFor(row: Row) {
  if (!row.sku) return null;
  if (!legacyIndex) {
    legacyIndex = new Map();
    for (const product of legacyProducts()) {
      const k = key(product.name, product.sku);
      legacyIndex.set(k, legacyIndex.has(k) ? null : product);
    }
  }
  return legacyIndex.get(key(row.title, row.sku)) || null;
}

function imageUrl(value: string | null | undefined) {
  if (!value) return null;
  const url = value.trim();
  const wix = url.match(/^wix:image:\/\/v1\/([^/#]+)/);
  const candidate = wix ? `https://static.wixstatic.com/media/${wix[1]}` : url;
  try {
    const parsed = new URL(candidate);
    const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : "";
    if (parsed.protocol === "https:" && (
      ["static.wixstatic.com", "i.ebayimg.com", "i.etsystatic.com"].includes(parsed.hostname) ||
      (parsed.hostname === supabaseHost && parsed.pathname.startsWith("/storage/v1/object/public/"))
    )) return parsed.href;
  } catch { /* Invalid legacy photo URL. */ }
  return null;
}

function toProduct(row: Row): Product {
  const legacy = legacyFor(row);
  const photos = [imageUrl(row.image_url), ...(legacy?.imageUrls || []).map(imageUrl)]
    .filter((url): url is string => !!url);
  return catalogQuality({
    id: row.id,
    slug: row.slug,
    name: row.title,
    description: row.description || legacy?.description || "",
    price: Number(row.price) || 0,
    imageUrls: [...new Set(photos)],
    collection: row.category
      ? row.category.split(";").map(item => item.trim()).filter(Boolean)
      : legacy?.collection || [],
    sku: row.sku || "",
    visible: row.published === true,
    inventory: Number(row.inventory) || 0
  });
}

// Query every page before filtering or paginating results, not just the first
// 1,000 rows allowed by the default PostgREST response limit.
export const getLiveProducts = cache(async () => {
  const supabase = database();
  const products: Product[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase.from("products").select(fields)
      .eq("published", true).gt("inventory", 0)
      .order("id", { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
    if (error) {
      console.error("Catalog read failed:", error.code);
      throw new Error("Catalog unavailable");
    }
    const page = (data || []) as Row[];
    products.push(...page.map(toProduct));
    if (page.length < PAGE_SIZE) break;
  }
  return products;
});

// Database slug first: shared storage references (SKU) are not unique.
// Only recover old CSV URLs when BOTH title and SKU identify exactly one row.
export const getLiveProductBySlug = cache(async (slug: string) => {
  const supabase = database();
  const { data, error } = await supabase.from("products").select(fields)
    .eq("slug", slug).maybeSingle();
  if (error) throw new Error("Catalog unavailable");
  if (data) return data.published === true ? toProduct(data as Row) : null;
  const matches = legacyProducts().filter(p => p.slug === slug);
  if (matches.length !== 1) return null;
  const legacy = matches[0];
  const result = await supabase.from("products").select(fields)
    .eq("title", legacy.name).eq("sku", legacy.sku).limit(2);
  if (result.error) throw new Error("Catalog unavailable");
  const matched = (result.data || []) as Row[];
  if (matched.length === 1) return matched[0].published === true ? toProduct(matched[0]) : null;
  if (matched.length > 1) return null;
  // Older imports may have no SKU. Recover only an exact, unique title.
  if (legacyProducts().filter(p => p.name === legacy.name).length !== 1) return null;
  const byTitle = await supabase.from("products").select(fields).eq("title", legacy.name).limit(2);
  if (byTitle.error) throw new Error("Catalog unavailable");
  const rows = (byTitle.data || []) as Row[];
  return rows.length === 1 && !rows[0].sku && rows[0].published === true ? toProduct(rows[0]) : null;
});

// Legacy Wix URL recovery. Duplicate source titles can represent entirely
// different originals (e.g. two paintings titled "Moored Boats"). Refuse
// ambiguous links rather than diverting traffic to a different work.
export const getLegacyWixTarget = cache(async (slug:string):Promise<string|null> => {
  const {legacySlugCandidates}=await import("./legacy-url");
  const candidates=legacySlugCandidates(slug);
  if(!candidates.length)return null;
  const supabase=database();
  const result=await supabase.from("products").select("id,slug,title,published").in("slug",candidates).limit(3);
  if(result.error)throw new Error("Catalog unavailable");
  if(!result.data||result.data.length!==1||result.data[0].published!==true)return null;
  const row=result.data[0];
  const sameTitle=await supabase.from("products").select("id").eq("title",row.title).limit(2);
  if(sameTitle.error)throw new Error("Catalog unavailable");
  if(sameTitle.data?.length!==1||sameTitle.data[0].id!==row.id)return null;
  return row.slug;
});
