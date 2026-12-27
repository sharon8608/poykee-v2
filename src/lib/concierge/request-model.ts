import type { QuoteArtwork, TradeRequest } from "./trade";

export type RequestStatus = "submitted" | "reviewing" | "closed";
export const REQUEST_STATUSES: Record<RequestStatus, string> = {
  submitted: "Received", reviewing: "Under review", closed: "Closed",
};
export type RequestInput = { requestKey: string; itemIds: string[]; form: TradeRequest };
export type StoredForm = Omit<TradeRequest, "quantity" | "budget" | "currency"> & {
  quantity: number; budgetCents: number | null; currency: "USD" | "EUR";
};
export type ValidatedRequest = { requestKey: string; itemIds: string[]; form: StoredForm };
export type RequestRecord = {
  id: string; status: RequestStatus; created_at: string; business: string; country: string;
  quantity: number; currency: "USD" | "EUR"; budget_cents: number | null; interests: string;
  items: QuoteArtwork[];
};
export const REQUEST_PUBLIC_FIELDS = "id,status,created_at,business,country,quantity,currency,budget_cents,interests,items";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validRequestId(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function clean(value: unknown, max: number, required = false) {
  if (typeof value !== "string" || Array.from(value).length > max || value.includes("\u0000")) throw new Error("Invalid field");
  const result = value.trim();
  if (required && !result) throw new Error("Missing field");
  return result;
}
export function moneyToCents(value: string): number | null {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2,"0") || "0");
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 100000000 ? cents : null;
}
function strictKeys(record: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(record).every(key => keys.includes(key));
}

export function validateRequest(input: unknown): ValidatedRequest | null {
  try {
    if (!object(input) || !strictKeys(input, ["requestKey","itemIds","form"]) || !validRequestId(input.requestKey) ||
      !Array.isArray(input.itemIds) || input.itemIds.length > 12 || !input.itemIds.every(id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id)) ||
      new Set(input.itemIds).size !== input.itemIds.length || !object(input.form) ||
      !strictKeys(input.form, ["business","country","website","quantity","budget","currency","interests","notes"])) return null;
    const form = input.form;
    const quantity = clean(form.quantity, 4, true);
    if (!/^\d{1,4}$/.test(quantity) || Number(quantity) < 1 || Number(quantity) > 1000) return null;
    if (form.currency !== "USD" && form.currency !== "EUR") return null;
    const budget = clean(form.budget, 12);
    const budgetCents = budget ? moneyToCents(budget) : null;
    if (budget && budgetCents === null) return null;
    const interests = clean(form.interests, 500);
    const notes = clean(form.notes, 500);
    if (!input.itemIds.length && !interests && !notes) return null;
    return {
      requestKey: input.requestKey,
      itemIds: [...input.itemIds],
      form: {
        business: clean(form.business,120,true),
        country: clean(form.country,80,true),
        website: clean(form.website,150),
        quantity: Number(quantity), budgetCents, currency: form.currency, interests, notes,
      },
    };
  } catch { return null; }
}

export function validDraftReview(input: { notes: unknown; amount: unknown; currency: unknown }) {
  try {
    const notes = clean(input.notes, 2000);
    const amount = clean(input.amount, 12);
    const cents = amount ? moneyToCents(amount) : null;
    if (amount && cents === null || (input.currency !== "USD" && input.currency !== "EUR")) return null;
    return { notes, draftAmountCents: cents, currency: input.currency };
  } catch { return null; }
}
