// Run after installing the repository's real dependencies: node --test tests/inventory-preview.integration.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {previewInventoryCsv} from "../src/lib/concierge/inventory-preview.ts";
import {STOCK_FIELDS} from "../src/lib/concierge/verified-stock.ts";
const now=new Date("2026-12-27T10:00:00Z");
const date="2026-12-27T09:00:00Z";
const csv=(rows)=>[STOCK_FIELDS.join(","),...rows.map(row=>row.join(","))].join("\r\n");
const record=(ref,id,other={})=>[ref,id,other.location||"FR",other.status||"available",date,date,id?date:"",other.evidence||'"photo, confirmed"'];
const catalog=[{id:"a",slug:"art-a",name:"Artwork A",collection:["Paintings"],description:"",sku:"",imageUrls:["https://i.ebayimg.com/example.jpg"],price:180,inventory:1,visible:true}];
test("CSV quoted evidence and offline works counted without exposing evidence",()=>{
  const preview=previewInventoryCsv(csv([record("FR-A","a"),record("IL-B","",{location:"IL"})]),catalog,now,7);
  assert.equal(preview.counts.eligible,1);assert.equal(preview.counts.offline,1);assert.equal(preview.issueCount,0);
  assert.doesNotMatch(JSON.stringify(preview),/photo|FR-A/);
});
test("duplicate identity rows excluded and diagnostics include approximate record numbers",()=>{
  const preview=previewInventoryCsv(csv([record("FR-A","a"),record("fr-a","",{status:"bad"})]),catalog,now,7);
  assert.equal(preview.counts.conflict,2);assert.equal(preview.counts.eligible,0);
  assert.deepEqual(preview.issues.map(issue=>issue.row),[2,3]);
});
test("invalid CSV headers and malformed columns fail closed",()=>{
  assert.throws(()=>previewInventoryCsv("title,price\nArtwork,150",catalog,now,7));
  assert.throws(()=>previewInventoryCsv(STOCK_FIELDS.join(",")+"\nonly-one-column",catalog,now,7));
});
