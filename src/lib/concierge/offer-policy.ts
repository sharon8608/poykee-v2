// Internal policy foundation only. No route imports this module, no live
// floor prices are configured here and the result must not become public.
// Every offer needs human approval until an explicit future policy enables it.
export type OfferCurrency = "USD" | "EUR";
type VerifiedWork = {
  id: string;
  confirmedInStock: boolean;
  checkedAt: string;
  currency: OfferCurrency;
  priceFloorCents: number | null;
};
type Offer = {
  ids: string[];
  artworkAmountCents: number;
  currency: OfferCurrency;
  excludesShippingAndTaxes: boolean;
};

export type OfferReview =
  | { status: "manual_review"; reason: "invalid_offer" | "missing_or_stale_stock" | "missing_floor" | "currency_mismatch" | "shipping_not_separated" }
  | { status: "manual_review"; reason: "below_private_limits" | "within_private_limits" };

export function reviewOffer(offer: Offer, verifiedWorks: VerifiedWork[], now: Date, maxStockAgeMs = 24 * 60 * 60 * 1000): OfferReview {
  const manual = (reason: OfferReview["reason"]): OfferReview => ({ status: "manual_review", reason });
  if (!offer.ids.length || offer.ids.length > 12 || new Set(offer.ids).size !== offer.ids.length ||
    !Number.isSafeInteger(offer.artworkAmountCents) || offer.artworkAmountCents <= 0 ||
    !Number.isFinite(now.getTime()) || !Number.isFinite(maxStockAgeMs) || maxStockAgeMs <= 0) return manual("invalid_offer");
  if (!offer.excludesShippingAndTaxes) return manual("shipping_not_separated");
  let combinedFloor = 0;
  for (const id of offer.ids) {
    const matches = verifiedWorks.filter(work => work.id === id);
    if (matches.length !== 1) return manual("missing_or_stale_stock");
    const work = matches[0];
    const age = now.getTime() - Date.parse(work.checkedAt);
    if (!work.confirmedInStock || !Number.isFinite(age) || age < 0 || age > maxStockAgeMs) return manual("missing_or_stale_stock");
    if (work.currency !== offer.currency) return manual("currency_mismatch");
    if (work.priceFloorCents === null || !Number.isSafeInteger(work.priceFloorCents) || work.priceFloorCents <= 0) return manual("missing_floor");
    combinedFloor += work.priceFloorCents;
    if (!Number.isSafeInteger(combinedFloor)) return manual("invalid_offer");
  }
  // Never return the floor or accept an offer from this module.
  return manual(offer.artworkAmountCents < combinedFloor ? "below_private_limits" : "within_private_limits");
}
