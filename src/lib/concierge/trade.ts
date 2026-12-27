import type { Product } from "../products";

export const MAX_SELECTION = 12;
export function selectionIds(input: unknown): string[] {
  const values = Array.isArray(input) ? input : [];
  return [...new Set(values.filter((id): id is string =>
    typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id)))].slice(0, MAX_SELECTION);
}

export function selectedCatalogWorks(products: Product[], ids: string[]): Product[] {
  const available = new Map(products.filter(p => p.visible && p.inventory > 0 && p.imageUrls.length > 0).map(p => [p.id, p]));
  return selectionIds(ids).flatMap(id => {
    const product = available.get(id);
    return product ? [product] : [];
  });
}

export type QuoteArtwork = { id: string; name: string; reference: string; slug: string; price: number };
export type TradeRequest = { business: string; country: string; website: string; quantity: string; budget: string; currency: string; interests: string; notes: string };
const line = (input: string, length: number) => Array.from(input.replace(/[\r\n\u0000-\u001f]/g, " ").trim()).slice(0, length).join("");
export function tradeEmail(form: TradeRequest, works: QuoteArtwork[]) {
  const currency = form.currency === "EUR" ? "EUR" : "USD";
  const validBudget = /^\d+(?:\.\d{1,2})?$/.test(form.budget) && Number(form.budget) > 0;
  const email = [
    "Hello Poykee,", "",
    "I am interested in purchasing artwork for resale or a trade project.",
    "Business: " + line(form.business, 120),
    "Country: " + line(form.country, 80),
    form.website.trim() ? "Website/social profile: " + line(form.website, 150) : "",
    "Target quantity: " + line(form.quantity, 40),
    validBudget ? "Target budget per artwork: " + line(form.budget, 20) + " " + currency : "",
    form.interests.trim() ? "What I am looking for: " + line(form.interests, 500) : "",
    "",
    ...(works.length ? ["Selected catalog works:", ...works.slice(0, MAX_SELECTION).map((work, i) =>
      (i + 1) + ". " + line(work.name, 120) + " — ref " + line(work.reference, 100) + " — " +
      (work.price > 0 ? "listed USD " + work.price.toFixed(2) : "price on request") +
      " — https://poykee.com/products/" + encodeURIComponent(work.slug))] : []),
    form.notes.trim() ? "\nAdditional information: " + line(form.notes, 500) : "",
    "", "Could you please confirm current stock, dimensions, condition, your best trade price, and shipping options?",
    "", "Thank you.",
  ].filter((entry, i, all) => entry !== "" || (i > 0 && all[i - 1] !== "")).join("\n");
  return { subject: "Poykee trade / artwork selection enquiry", body: email };
}
