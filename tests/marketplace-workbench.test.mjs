import test from "node:test";
import assert from "node:assert/strict";
import {importReport,parseCsv,matchListings,photoIdentity,reviewLink,makePublicationDraft,normalizeStoredListing,normalizeCatalog,moneyMinor,restoreSession,SESSION_SCHEMA} from "../src/lib/marketplaces/workbench.ts";
const now=new Date("2026-12-27T12:00:00.000Z"),date="2026-12-27T10:00:00Z";
const p=(id="p1",title="Landscape",sku="FR-A",image="https://i.ebayimg.com/images/g/X_ab/s-l1600.jpg")=>({id,slug:id,title,sku,description:"Oil on panel",price:30000,imageUrls:[image],published:true,inventory:1,category:"Painting"});
const options={provider:"ebay",account:"oldmasterart",kind:"active",observedAt:date};
const csv="Item number,Title,Custom label (SKU),Current price,Currency,Available quantity,Picture URL\n000123456789012345,Landscape,FR-A,250.00,USD,1,https://i.ebayimg.com/images/g/X_ab/s-l500.jpg\n";
const report=()=>importReport(csv,options,now);
test("CSV retains exact large and zero-prefixed IDs, amounts and account; quoted cells handled",()=>{
  const r=report();assert.equal(r.listings[0].listingId,"000123456789012345");assert.equal(r.listings[0].priceMinor,25000);assert.equal(r.listings[0].account,"oldmasterart");
  assert.deepEqual(parseCsv('a,b\r\n"hello, world","two\nlines"\r\n'),[["a","b"],["hello, world","two\nlines"]]);
  assert.deepEqual(parseCsv('a;b\n"a""b";c',";"),[["a","b"],['a"b',"c"]]);
});
test("French-style decimal fields and explicit currency without ambiguous thousands",()=>{assert.equal(moneyMinor("199,99"),19999);assert.equal(moneyMinor("USD 19.90"),1990);assert.equal(moneyMinor("1,234"),null);assert.equal(moneyMinor("0"),null);});
test("invalid CSV, truncated rows, missing listing IDs, duplicate active IDs and invalid dates are rejected",()=>{
  assert.throws(()=>parseCsv('id,title\n"bad'),/unterminated/);assert.throws(()=>importReport("title,price\nLandscape,100",options,now),/listing ID/);
  assert.throws(()=>importReport("listing_id,title,quantity\n123,test",options,now),/column count/);
  assert.throws(()=>importReport("listing_id,title\n123,test\n123,test",options,now),/Duplicate listing ID/);
  assert.throws(()=>importReport("listing_id,title\n1.2E+10,test",options,now),/Invalid or missing/);
  assert.throws(()=>importReport(csv,{...options,observedAt:"2026-02-31T10:00:00Z"},now),/export time/);
  assert.throws(()=>importReport(csv,{...options,observedAt:"2026-12-28T10:00:00Z"},now),/export time/);
  assert.throws(()=>importReport("listing_id,title\n",options,now),/No listing rows/);
});
test("account scope preserves two similar listing IDs and exact image+title is a review suggestion",()=>{
  const rows=[...report().listings,...importReport(csv,{...options,account:"europeanheritageart"},now).listings];const m=matchListings([p()],rows);
  assert.equal(m.length,2);assert.notEqual(m[0].key,m[1].key);assert.equal(m[0].decision,"strong_review");assert.equal(m[0].listing.linkedProductId,null);assert.match(m[0].notes.join(" "),/No candidate is automatically linked/);
  assert.equal(photoIdentity("https://i.ebayimg.com/images/g/X_ab/s-l500.jpg"),photoIdentity(p().imageUrls[0]));assert.notEqual(photoIdentity("https://example.com/photo?a=one"),photoIdentity("https://example.com/photo?a=two"));
});
test("shared storage SKU/title alone cannot establish identity; duplicate photo candidates ambiguous",()=>{
  const l={...report().listings[0],imageUrls:[]};const m=matchListings([p(),p("p2","Different","FR-A","https://example.com/b.jpg")],[l])[0];assert.equal(m.decision,"ambiguous");
  const unique=matchListings([p()],[l])[0];assert.equal(unique.decision,"review");
  const duplicated=matchListings([p(),p("p2","Landscape","FR-A")],report().listings)[0];assert.equal(duplicated.decision,"ambiguous");
});
test("unlinked listing remains unmatched; existing link conflicting with image does not override evidence",()=>{
  const l={...report().listings[0],title:"Other",sku:"none",imageUrls:[]};assert.equal(matchListings([p()],[l])[0].decision,"unmatched");
  const conflict=matchListings([p(),p("p2","Other","OTHER","https://example.com/z.jpg")],[{...report().listings[0],linkedProductId:"p2"}])[0];assert.equal(conflict.decision,"ambiguous");
  assert.throws(()=>matchListings([p(),p()],report().listings),/Duplicate catalog ID/);
});
test("orders group by ID and block even after newer active observation; customer fields discarded",()=>{
  const orders=importReport("Item number,Order number,Buyer name,Buyer email\n000123456789012345,ORD-1,Person,private@example.com\n000123456789012345,ORD-2,Person,private@example.com",{...options,kind:"orders",observedAt:"2026-12-26T10:00:00Z"},now);
  assert.deepEqual(orders.listings[0].orderIds,["ORD-1","ORD-2"]);assert.doesNotMatch(JSON.stringify(orders),/Person|private@example/);
  const m=matchListings([p()],[...orders.listings,...report().listings])[0];assert.equal(m.saleSignal,true);assert.equal(m.listing.status,"sale_signal");
  assert.equal(matchListings([p()],[{...report().listings[0],quantity:0}])[0].saleSignal,true);
});
test("manual link requires explicit existing product ID and evidence",()=>{
  const m=matchListings([p()],report().listings)[0];assert.throws(()=>reviewLink(m,[p()],"missing","photo checked",now),/Select/);assert.throws(()=>reviewLink(m,[p()],"p1","",now),/Select/);assert.equal(reviewLink(m,[p()],"p1","Inventory photo 001 reviewed",now).productId,"p1");
});
const draftInput=(overrides={})=>({product:p(),provider:"ebay",account:"oldmasterart",action:"create",listingId:"",title:"Landscape, oil on panel",description:"Oil on panel",price:"250.00",currency:"USD",matches:[],reviews:[],...overrides});
test("new drafts do not assume price, currency or an executable marketplace file",()=>{
  const d=makePublicationDraft(draftInput(),now);assert.equal(d.state,"draft_only");assert.equal(d.priceMinor,25000);assert.match(d.warnings.join(" "),/Physical stock/);
  assert.throws(()=>makePublicationDraft(draftInput({price:""}),now),/positive price/);assert.throws(()=>makePublicationDraft(draftInput({currency:"XYZ"}),now),/currency/);
  assert.throws(()=>makePublicationDraft(draftInput({provider:"poykee",account:"poykee"}),now),/already has a Poykee/);
});
test("duplicate listing guards, explicit link required for revise/end, and draft warnings preserve sale signals",()=>{
  const matches=matchListings([p()],report().listings);assert.throws(()=>makePublicationDraft(draftInput({matches}),now),/possible corresponding listing/);
  assert.throws(()=>makePublicationDraft(draftInput({matches,action:"end",listingId:matches[0].listing.listingId}),now),/exact existing listing ID/);
  const reviews=[reviewLink(matches[0],[p()],"p1","Photo independently verified",now)];
  const end=makePublicationDraft(draftInput({matches,reviews,action:"end",listingId:matches[0].listing.listingId,price:"",currency:""}),now);assert.equal(end.listingId,"000123456789012345");assert.equal(end.priceMinor,null);
  const saleMatches=matchListings([p()],[{...report().listings[0],quantity:0}]);const d=makePublicationDraft(draftInput({matches:saleMatches,account:"europeanheritageart"}),now);assert.match(d.warnings.join(" "),/Sale\/zero quantity/);
});
test("stored observations and catalog normalization read explicit fields and preserve account IDs",()=>{
  const l=normalizeStoredListing({provider:"etsy",account_id:"123",listing_id:"444",title:"Art",status:"active",price:45,currency:"EUR",quantity:1,last_synced_at:"2026-12-27T10:00:00.123456+00:00",access_token:"private-token"},now);assert.equal(l?.observedAt,"2026-12-27T10:00:00.123Z");assert.doesNotMatch(JSON.stringify(l),/private-token/);
  const c=normalizeCatalog({id:"p1",slug:"paint",title:"Art",price:350,published:true,inventory:1,image_url:"https://i.ebayimg.com/images/g/I/s-l500.jpg"},{image_urls:["https://i.etsystatic.com/a.jpg"]});assert.equal(c?.price,35000);assert.equal(c?.imageUrls.length,2);
});
test("session is revalidated on current catalog; forged mapping rejected and removed catalog drafts not restored",()=>{
  const reports=[report()],m=matchListings([p()],reports[0].listings)[0];const reviews=[reviewLink(m,[p()],"p1","Compared photo",now)];const drafts=[makePublicationDraft(draftInput({account:"europeanheritageart",matches:[m],reviews}),now)];
  const value={schema:SESSION_SCHEMA,reports,reviews,drafts};const restored=restoreSession(value,[p()],[],now);assert.equal(restored.reviews.length,1);assert.equal(restored.drafts.length,1);
  const absent=restoreSession(value,[],[],now);assert.equal(absent.drafts.length,0);assert.ok(absent.warnings.length>0);
  const forged=structuredClone(value);forged.reports[0].listings[0].linkedProductId="p1";assert.throws(()=>restoreSession(forged,[p()],[],now),/Conflicting archived listing/);
  const forged2=structuredClone(value);forged2.reports[0].listings[0].status="sold";assert.equal(restoreSession(forged2,[p()],[],now).reports[0].listings[0].status,"active");
});
