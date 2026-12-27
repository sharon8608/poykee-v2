import test from "node:test";
import assert from "node:assert/strict";
import {assessVerifiedStock,validateStockRow,stockMaxAgeDays,newlyLinkedOrVerifiedAt} from "../src/lib/concierge/verified-stock.ts";
import {buildMatchPreviews,buildPrivateMatchDraft} from "../src/lib/concierge/match-preview.ts";
import {evaluatePrivateLot} from "../src/lib/concierge/offer-assessment.ts";

const now=new Date("2026-12-27T10:00:00Z"),recent="2026-12-27T09:00:00Z",older="2026-11-01T09:00:00Z";
const product=(id,name="Madonna",collection="Paintings",price=150,other={})=>({id,name,slug:id,description:"",collection:[collection],price,visible:true,inventory:1,imageUrls:["https://i.ebayimg.com/example.jpg"],sku:"NONUNIQUE",...other});
const row=(ref,id,other={})=>({stock_ref:ref,product_id:id,location:"IL",status:"available",checked_at:recent,first_verified_at:recent,catalog_linked_at:id?recent:null,evidence_ref:"verified-photo-"+ref,...other});
const catalog=[product("a"),product("b","Portrait","Drawings",130),product("c","Christ","Paintings",320)];
const preference=(id,owner,label,query="Religious",type="paintings",max=20000)=>({id,owner_id:owner,label,query,art_type:type,max_usd_cents:max,created_at:older});
const assess=(products,rows)=>assessVerifiedStock(products,rows,now);
test("exact immutable IDs and distinct physical references, both locations, not SKU matching",()=>{
  const s=assess(catalog,[row("il-10","a"),row("fr-2","b",{location:"FR"}),row("fr-3",null,{location:"FR"})]);
  assert.deepEqual(s.products.map(p=>p.id),["a","b"]);
  assert.equal(s.eligible.get("a").stock_ref,"IL-10");
  assert.equal(s.counts.offline,1);
  assert.equal(s.counts.eligible,2);
  assert.ok(!Object.hasOwn(s.products[0],"location"));
  assert.ok(!Object.hasOwn(s.products[0],"evidence_ref"));
});
test("sold, reserved, unverified, stale, unpublished and unlinked records excluded",()=>{
  const products=Array.from({length:8},(_,i)=>product("p"+i));
  products[5].inventory=0;products[6].visible=false;products[7].imageUrls=[];
  const s=assess(products,[row("1","p0",{status:"sold"}),row("2","p1",{status:"reserved"}),row("3","p2",{status:"unverified"}),row("4","p3",{checked_at:older,first_verified_at:older}),row("5","p4"),row("6","p5"),row("7","p6"),row("8","p7"),row("9","absent"),row("10",null)]);
  assert.deepEqual(s.products.map(p=>p.id),["p4"]);
  assert.deepEqual(s.counts,{records:10,eligible:1,offline:1,unavailable:3,stale:1,invalid:0,conflict:0,notPublished:4});
});
test("conflicting physical references including a malformed row exclude all affected works",()=>{
  const s=assess(catalog,[row("il-1","a"),row(" IL-1 ","b",{status:"garbage"}),row("il-3","c")]);
  assert.deepEqual(s.products.map(p=>p.id),["c"]);
  assert.equal(s.counts.conflict,2);
});
test("duplicate catalog links and duplicate catalog IDs both fail closed",()=>{
  const s=assess([...catalog,product("b")],[row("il-1","a"),row("fr-2","a",{location:"FR"}),row("il-3","b"),row("il-4","c")]);
  assert.deepEqual(s.products.map(p=>p.id),["c"]);
  assert.equal(s.counts.conflict,3);
});
test("invalid IDs, dates including calendar rollover, future dates, and missing evidence rejected",()=>{
  for(const other of [{product_id:"a?bad"},{location:"US"},{checked_at:"2026-02-31T00:00:00Z"},{checked_at:"2026-12-26T24:00:00Z"},{checked_at:"2026-12-28T00:00:00Z"},{first_verified_at:null},{catalog_linked_at:null},{evidence_ref:"   "},{status:["available"]},{first_verified_at:"2026-12-27T09:30:00Z"}])
    assert.equal(validateStockRow(row("il-1","a",other),now),null,JSON.stringify(other));
  assert.ok(validateStockRow(row("il-1","a",{checked_at:"2026-12-27T11:00:00+02:00"}),now));
});
test("only truly new verification or new catalogue link triggers match, not a routine recheck",()=>{
  const s=assess(catalog,[row("il-1","a",{first_verified_at:older,catalog_linked_at:older}),row("fr-2","b",{first_verified_at:older}),row("il-3","c")]);
  assert.equal(newlyLinkedOrVerifiedAt(s.eligible.get("a")),Date.parse(older));
  const matches=buildMatchPreviews(s,[preference("1","buyer1","Devotional"),preference("2","buyer2","Portraits","Portrait","drawings")],[],now,14);
  assert.deepEqual(matches.map(g=>[g.ownerId,g.works.map(w=>w.id)]),[["buyer2",["b"]]]);
});
test("two matching preferences, one physical work, and only reviewed buyer excluded",()=>{
  const s=assess(catalog,[row("il-1","a"),row("fr-2","b"),row("il-3","c")]);
  const prefs=[preference("1","A","Devotional"),preference("2","A","Madonnas","Madonna"),preference("3","B","Other devotional")];
  const matches=buildMatchPreviews(s,prefs,[],now,7);
  assert.equal(matches.length,2);
  assert.equal(matches[0].total,1);
  assert.deepEqual(matches[0].works[0].searchLabels,["Devotional","Madonnas"]);
  const reviewed=buildMatchPreviews(s,prefs,[{owner_id:"A",stock_ref:"il-1"}],now,7);
  assert.deepEqual(reviewed.map(g=>g.ownerId),["B"]);
});
test("wrong budget, currency, type, malformed or empty criteria cannot match",()=>{
  const s=assess(catalog,catalog.map(p=>row("il-"+p.id,p.id)));
  const prefs=[preference("1","a","EUR","Religious under 150 euros"),preference("2","b","Small amount","Religious","paintings",10000),preference("3","c","Invalid type","Religious","sculpture"),preference("4","d","All","","",null),preference("5","e","Bad price","Religious","paintings",-1)];
  assert.deepEqual(buildMatchPreviews(s,prefs,[],now,14),[]);
});
test("private text draft is bounded and does not include price, location, evidence or floor",()=>{
  const draft=buildPrivateMatchDraft(Array.from({length:10},(_,i)=>product("work"+i,"Artwork "+i,"Paintings",350,{floor_cents:18000,location:"IL",evidence_ref:"private"})));
  assert.match(draft.body,/dimensions, availability and trade pricing/);
  assert.match(draft.body,/https:\/\/poykee\.com\/products\/work0/);
  assert.doesNotMatch(draft.body,/work8|18000|350|private|IL/);
});
test("quote check uses current exact stock and private floors; no acceptance or disclosure",()=>{
  const stock=assess(catalog,[row("il-a","a"),row("fr-b","b")]);
  const input={ids:["a","b"],amount:"250",currency:"USD",excludesShippingAndTaxes:true};
  const floors=[{product_id:"a",currency:"USD",floor_cents:10000},{product_id:"b",currency:"USD",floor_cents:15000}];
  assert.deepEqual(evaluatePrivateLot(input,stock,floors,now),{status:"manual_review",reason:"within_private_limits"});
  assert.deepEqual(evaluatePrivateLot({...input,amount:"249.99"},stock,floors,now),{status:"manual_review",reason:"below_private_limits"});
  assert.equal(evaluatePrivateLot({...input,ids:["a","c"]},stock,floors,now).reason,"missing_or_stale_stock");
  assert.equal(evaluatePrivateLot(input,stock,floors.slice(0,1),now).reason,"missing_floor");
  assert.equal(evaluatePrivateLot(input,stock,[...floors,floors[0]],now).reason,"missing_floor");
  assert.equal(evaluatePrivateLot({...input,currency:"EUR"},stock,floors,now).reason,"currency_mismatch");
  assert.equal(evaluatePrivateLot({...input,excludesShippingAndTaxes:false},stock,floors,now).reason,"shipping_not_separated");
});
test("browse freshness does not become a fresh quote confirmation",()=>{
  const stock=assess(catalog,[row("il-a","a",{checked_at:"2026-12-25T09:00:00Z",first_verified_at:older,catalog_linked_at:older})]);
  assert.equal(stock.products.length,1);
  assert.equal(evaluatePrivateLot({ids:["a"],amount:"500",currency:"USD",excludesShippingAndTaxes:true},stock,[{product_id:"a",currency:"USD",floor_cents:10000}],now).reason,"missing_or_stale_stock");
});
test("invalid freshness settings and unsupported match windows rejected",()=>{
  assert.equal(stockMaxAgeDays(undefined),7);
  assert.equal(stockMaxAgeDays("30"),30);
  for(const value of ["0","31","two","1.5"])assert.throws(()=>stockMaxAgeDays(value));
  assert.throws(()=>buildMatchPreviews(assess(catalog,[]),[],[],now,31));
});
