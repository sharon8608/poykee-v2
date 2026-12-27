import { reviewOffer, type OfferCurrency, type OfferReview } from "./offer-policy.ts";
import type { StockAssessment } from "./verified-stock.ts";
import { validProductId } from "./verified-stock.ts";
import { moneyToCents } from "./request-model.ts";

export type PrivateFloorRule={product_id:string;currency:OfferCurrency;floor_cents:number};
export function evaluatePrivateLot(input:{ids:string[];amount:string;currency:string;excludesShippingAndTaxes:boolean},
  stock:StockAssessment,floors:PrivateFloorRule[],now:Date):OfferReview {
  const cents=moneyToCents(input.amount);
  if(cents===null||!["USD","EUR"].includes(input.currency)||input.ids.some(id=>!validProductId(id)))return {status:"manual_review",reason:"invalid_offer"};
  const currency=input.currency as OfferCurrency;
  const rows=input.ids.flatMap(id=>{
    const row=stock.eligible.get(id);
    if(!row)return [];
    const rules=floors.filter(floor=>floor.product_id===id);
    const rule=rules.length===1?rules[0]:null;
    return [{id,confirmedInStock:true,checkedAt:row.checked_at,
      currency:rule?.currency??currency,priceFloorCents:rule?.floor_cents??null}];
  });
  return reviewOffer({ids:input.ids,artworkAmountCents:cents,currency,excludesShippingAndTaxes:input.excludesShippingAndTaxes},rows,now);
}
