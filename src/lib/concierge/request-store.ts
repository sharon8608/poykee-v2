import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getActor, requireAdmin, requireTrade, tradePortalEnabled, tradeWritesEnabled } from "@/lib/auth/server";
import { getLiveProducts } from "@/lib/catalog";
import { getConciergeProducts } from "./stock-store";
import { selectedCatalogWorks } from "./trade";
import type { SavedSearch, NewSavedSearch } from "./saved-search";
import { REQUEST_PUBLIC_FIELDS, type RequestRecord, type ValidatedRequest, type RequestStatus, validRequestId, validDraftReview, moneyToCents } from "./request-model";

const REQUESTS = "poykee_trade_requests";
const REVIEWS = "poykee_trade_reviews";
const FLOORS = "poykee_trade_price_floors";
function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Trade database unavailable");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) }
  });
}
export type SaveResult = { ok: true; id: string; duplicate: boolean } | { ok: false; status: number; message: string };
export async function saveTradeRequest(input: ValidatedRequest): Promise<SaveResult> {
  if (!tradeWritesEnabled()) return { ok: false, status: 503, message: "Online requests are not enabled." };
  const actor = await getActor();
  if (!actor || actor.role !== "trade") return { ok: false, status: 403, message: "Approved trade account required." };
  try {
    const supabase = db();
    // Idempotency: never retry a saved request under a different owner.
    const existing = await supabase.from(REQUESTS).select("id").eq("owner_id", actor.id)
      .eq("client_request_key", input.requestKey).maybeSingle();
    if (existing.error) throw new Error("Request lookup failed");
    if (existing.data?.id) return { ok: true, id: existing.data.id, duplicate: true };

    // Resolve IDs against current published catalog. Never trust client prices,
    // hidden works, ownership, or a client's request status.
    const catalog = input.itemIds.length ? await getConciergeProducts() : [];
    const works = selectedCatalogWorks(catalog, input.itemIds);
    if (works.length !== input.itemIds.length) return { ok: false, status: 409, message: "Your selection changed. Please review the current catalog before submitting." };
    const items = works.map(work => ({
      id: work.id,
      name: work.name,
      reference: work.sku || work.slug,
      slug: work.slug,
      price: Number.isFinite(work.price) && work.price > 0 ? work.price : 0,
    }));
    const form = input.form;
    const saved = await supabase.from(REQUESTS).insert({
      owner_id: actor.id, client_request_key: input.requestKey, contact_email: actor.email,
      business: form.business, country: form.country, website: form.website,
      quantity: form.quantity, currency: form.currency, budget_cents: form.budgetCents,
      interests: form.interests, notes: form.notes, items, status: "submitted",
    }).select("id").single();
    if (saved.error?.code === "23505") {
      const current = await supabase.from(REQUESTS).select("id").eq("owner_id", actor.id)
        .eq("client_request_key", input.requestKey).maybeSingle();
      if (current.data?.id && !current.error) return { ok: true, id: current.data.id, duplicate: true };
    }
    if (saved.error || !saved.data?.id) throw new Error("Request write failed");
    return { ok: true, id: saved.data.id, duplicate: false };
  } catch {
    return { ok: false, status: 503, message: "The request could not be saved. Please retry or use the email draft." };
  }
}

export async function listMyRequests(): Promise<RequestRecord[] | null> {
  const actor = await requireTrade();
  try {
    const result = await db().from(REQUESTS).select(REQUEST_PUBLIC_FIELDS)
      .eq("owner_id", actor.id).order("created_at", { ascending: false }).limit(50);
    return result.error ? null : (result.data as unknown as RequestRecord[]);
  } catch { return null; }
}

export type AdminRequest = RequestRecord & { contact_email: string; website: string; notes: string };
type InternalReview = { request_id: string; internal_notes: string; draft_amount_cents: number | null;
  currency: "USD" | "EUR"; updated_at: string };
const ADMIN_FIELDS = REQUEST_PUBLIC_FIELDS + ",contact_email,website,notes";
export async function listAdminRequests(): Promise<AdminRequest[] | null> {
  await requireAdmin();
  if (!tradePortalEnabled()) return [];
  try {
    const result = await db().from(REQUESTS).select(ADMIN_FIELDS).order("created_at", { ascending: false }).limit(100);
    return result.error ? null : (result.data as unknown as AdminRequest[]);
  } catch { return null; }
}
export async function getAdminRequest(id: string): Promise<{ request: AdminRequest; review: InternalReview | null } | null> {
  await requireAdmin();
  if (!tradePortalEnabled() || !validRequestId(id)) return null;
  try {
    const supabase = db();
    const [record, review] = await Promise.all([
      supabase.from(REQUESTS).select(ADMIN_FIELDS).eq("id", id).maybeSingle(),
      supabase.from(REVIEWS).select("request_id,internal_notes,draft_amount_cents,currency,updated_at").eq("request_id", id).maybeSingle(),
    ]);
    if (record.error || review.error || !record.data) return null;
    return { request: record.data as unknown as AdminRequest, review: review.data as InternalReview | null };
  } catch { return null; }
}
export async function saveAdminReview(id: string, fields: { notes: unknown; amount: unknown; currency: unknown }): Promise<boolean> {
  const actor = await requireAdmin();
  if (!tradeWritesEnabled() || !validRequestId(id)) return false;
  const review = validDraftReview(fields);
  if (!review) return false;
  try {
    const supabase = db();
    const exists = await supabase.from(REQUESTS).select("id").eq("id", id).maybeSingle();
    if (exists.error || !exists.data) return false;
    const result = await supabase.from(REVIEWS).upsert({
      request_id: id, internal_notes: review.notes, draft_amount_cents: review.draftAmountCents,
      currency: review.currency, reviewed_by: actor.id, updated_at: new Date().toISOString(),
    }, { onConflict: "request_id" });
    return !result.error;
  } catch { return false; }
}
export async function setAdminRequestStatus(id: string, status: RequestStatus): Promise<boolean> {
  await requireAdmin();
  if (!tradeWritesEnabled() || !validRequestId(id) || !["submitted","reviewing","closed"].includes(status)) return false;
  try {
    const result = await db().from(REQUESTS).update({ status }).eq("id", id).select("id").maybeSingle();
    return !result.error && Boolean(result.data);
  } catch { return false; }
}

type PrivateFloor = { product_id: string; currency: "USD" | "EUR"; floor_cents: number; updated_at: string };
export async function readPrivateFloor(productId: string): Promise<PrivateFloor | null> {
  await requireAdmin();
  if (!tradePortalEnabled() || !/^[a-zA-Z0-9_-]{1,100}$/.test(productId)) return null;
  try {
    const result = await db().from(FLOORS).select("product_id,currency,floor_cents,updated_at").eq("product_id", productId).maybeSingle();
    if (result.error) throw new Error("Private price unavailable");
    return result.data as PrivateFloor | null;
  } catch { throw new Error("Private price unavailable"); }
}
export async function savePrivateFloor(productId: string, amount: string, currency: string): Promise<boolean> {
  const actor = await requireAdmin();
  const cents = moneyToCents(amount);
  if (!tradeWritesEnabled() || !/^[a-zA-Z0-9_-]{1,100}$/.test(productId) || cents === null || !["USD","EUR"].includes(currency)) return false;
  try {
    const catalog = await getLiveProducts();
    if (!catalog.some(product => product.id === productId)) return false;
    const result = await db().from(FLOORS).upsert({
      product_id: productId, floor_cents: cents, currency, revised_by: actor.id, updated_at: new Date().toISOString(),
    }, { onConflict: "product_id" });
    return !result.error;
  } catch { return false; }
}

const SAVED = "poykee_trade_saved_searches";
const SAVED_FIELDS = "id,label,query,art_type,max_usd_cents,created_at";
export async function listMySavedSearches(): Promise<SavedSearch[] | null> {
  const actor = await requireTrade();
  try {
    const result = await db().from(SAVED).select(SAVED_FIELDS).eq("owner_id",actor.id).order("created_at",{ascending:false}).limit(50);
    return result.error ? null : result.data as SavedSearch[];
  } catch { return null; }
}
export async function createSavedSearch(search:NewSavedSearch): Promise<boolean> {
  const actor = await requireTrade();
  if(!tradeWritesEnabled())return false;
  try {
    const supabase=db();
    const count=await supabase.from(SAVED).select("id",{count:"exact",head:true}).eq("owner_id",actor.id);
    if(count.error||count.count===null||count.count>=50)return false;
    const result=await supabase.from(SAVED).insert({owner_id:actor.id,...search});
    return !result.error;
  }catch{return false;}
}
export async function deleteMySavedSearch(id:string): Promise<boolean> {
  const actor = await requireTrade();
  if(!tradeWritesEnabled()||!validRequestId(id))return false;
  try {
    const result=await db().from(SAVED).delete().eq("owner_id",actor.id).eq("id",id).select("id").maybeSingle();
    return !result.error&&Boolean(result.data);
  }catch{return false;}
}
