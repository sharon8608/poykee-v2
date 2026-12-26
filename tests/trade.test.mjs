import assert from "node:assert/strict";
import test from "node:test";
import { parseCriteria, refineCriteria, searchArtworks } from "../src/lib/concierge/search.ts";
import { selectionIds, selectedCatalogWorks, tradeEmail } from "../src/lib/concierge/trade.ts";
import { reviewOffer } from "../src/lib/concierge/offer-policy.ts";

const base = {visible:true, inventory:1, imageUrls:["https://i.ebayimg.com/test.jpg"], description:"", sku:""};
const item=(id,name,collection,price,more={})=>({...base,id,name,slug:id,collection:[collection],price,...more});
const stock=[item("painting","Madonna","Paintings",320),item("drawing","Christ","Drawings",180),item("portrait","Portrait","Drawings",120),item("sold","Madonna","Drawings",90,{inventory:0}),item("hidden","Madonna","Drawings",90,{visible:false})];

test("a follow-up replaces budget/type while preserving the previous subject",()=>{
 const base=parseCriteria("Religious paintings under $400");
 const final=refineCriteria(refineCriteria(base,"Only drawings"),"under $200");
 assert.equal(final.artType,"drawings");
 assert.equal(final.maxPrice,200);
 assert.deepEqual(final.subjects,["Religious"]);
 assert.deepEqual(searchArtworks(stock,final).map(p=>p.id),["drawing"]);
});
test("French follow-up and unknown human enquiry",()=>{
 const c=refineCriteria(parseCriteria("peinture religieuse sous $300"),"uniquement dessins");
 assert.equal(c.artType,"drawings");
 assert.equal(c.maxPrice,300);
 assert.deepEqual(searchArtworks(stock,c).map(p=>p.id),["drawing"]);
 assert.ok(refineCriteria(c,"dimensions et livraison?").issue);
 assert.ok(refineCriteria(c,"moins de 150 euros").issue);
});
test("selection is deduplicated, bounded and invalid IDs rejected",()=>{
 assert.deepEqual(selectionIds(["drawing","drawing","?bad","painting",5]),["drawing","painting"]);
 assert.equal(selectionIds(Array.from({length:20},(_,i)=>String(i))).length,12);
});
test("selection is revalidated against current catalog, retaining requested order",()=>{
 assert.deepEqual(selectedCatalogWorks(stock,["sold","drawing","hidden","painting","does-not-exist"]).map(p=>p.id),["drawing","painting"]);
});
test("quote draft correctly labels catalog USD and requested EUR without conversion",()=>{
 const draft=tradeEmail({business:"Example Shop",country:"France",website:"",quantity:"2",budget:"150",currency:"EUR",interests:"Religious art",notes:""},[{id:"drawing",name:"Christ",reference:"ref-1",slug:"drawing",price:180}]);
 assert.match(draft.body,/150 EUR/);
 assert.match(draft.body,/listed USD 180.00/);
 assert.match(draft.body,/confirm current stock/);
});
const now=new Date("2026-12-26T21:00:00Z");
const verified=[{id:"a",confirmedInStock:true,checkedAt:"2026-12-26T20:00:00Z",currency:"USD",priceFloorCents:10000},{id:"b",confirmedInStock:true,checkedAt:"2026-12-26T20:00:00Z",currency:"USD",priceFloorCents:15000}];
const offer={ids:["a","b"],artworkAmountCents:25000,currency:"USD",excludesShippingAndTaxes:true};
test("internal offer guard requires human approval and does not reveal the floors",()=>{
 const result=reviewOffer(offer,verified,now);
 assert.deepEqual(result,{status:"manual_review",reason:"within_private_limits"});
 assert.deepEqual(reviewOffer({...offer,artworkAmountCents:24999},verified,now),{status:"manual_review",reason:"below_private_limits"});
 assert.ok(!JSON.stringify(result).includes("25000"));
});
test("guard blocks missing, stale, sold, mixed-currency and shipping-inclusive offers",()=>{
 assert.equal(reviewOffer(offer,verified.slice(0,1),now).reason,"missing_or_stale_stock");
 assert.equal(reviewOffer(offer,[{...verified[0],checkedAt:"2026-12-24T00:00:00Z"},verified[1]],now).reason,"missing_or_stale_stock");
 assert.equal(reviewOffer(offer,[{...verified[0],confirmedInStock:false},verified[1]],now).reason,"missing_or_stale_stock");
 assert.equal(reviewOffer(offer,[{...verified[0],priceFloorCents:null},verified[1]],now).reason,"missing_floor");
 assert.equal(reviewOffer({...offer,currency:"EUR"},verified,now).reason,"currency_mismatch");
 assert.equal(reviewOffer({...offer,excludesShippingAndTaxes:false},verified,now).reason,"shipping_not_separated");
 assert.equal(reviewOffer({...offer,ids:["a","a"]},verified,now).reason,"invalid_offer");
});
