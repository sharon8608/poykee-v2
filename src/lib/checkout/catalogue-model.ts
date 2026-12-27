import {amountValid} from "../concierge/negotiation-model.ts";
// UI comparison amount only: the database recomputes it from current prices.
export function catalogueTotalCents(prices: number[]):number|null{
  if(prices.length<1||prices.length>12||prices.some(price=>typeof price!=="number"||!Number.isFinite(price)||price<.01))return null;
  const cents=prices.map(price=>Math.round(price*100));
  if(!cents.every(amountValid))return null;
  const total=cents.reduce((a,b)=>a+b,0);
  return amountValid(total)?total:null;
}
