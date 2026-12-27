import test from "node:test";
import assert from "node:assert/strict";
import {reconcileChannels} from "../src/lib/concierge/channel-reconciliation.ts";
const now=new Date("2026-12-27T10:00:00Z"),recent="2026-12-27T09:00:00Z",old="2026-12-25T09:00:00Z";
const registry=[{stock_ref:"FR-1",product_id:"p1",location:"FR",status:"available",checked_at:recent,first_verified_at:old,catalog_linked_at:old,evidence_ref:"synthetic evidence"},{stock_ref:"IL-2",product_id:"p2",location:"IL",status:"available",checked_at:recent,first_verified_at:old,catalog_linked_at:old,evidence_ref:"synthetic evidence"}];
const mappings=[{channel:"poykee",listing_id:"p1",stock_ref:"FR-1",product_id:"p1"},{channel:"ebay",listing_id:"111",stock_ref:"FR-1",product_id:"p1"},{channel:"poykee",listing_id:"p2",stock_ref:"IL-2",product_id:"p2"},{channel:"etsy",listing_id:"222",stock_ref:"IL-2",product_id:"p2"}];
const observations=mappings.map(m=>({channel:m.channel,listing_id:m.listing_id,status:"active",observed_at:recent,evidence_ref:"synthetic export"}));
const data=()=>structuredClone({registry,mappings,observations});
test("fresh explicit mappings in both regions with no observed conflicts",()=>{
 const r=reconcileChannels(data(),now);
 assert.deepEqual(r.counts,{review:0,block:0,clear:2});
 assert.equal(r.rows[0].stock_ref,"FR-1");
});
test("external sale or reservation is a block even if Poykee is active",()=>{
 for(const status of ["sold","reserved"]){const d=data();d.observations[1].status=status;d.observations[1].observed_at=old;
 const r=reconcileChannels(d,now);assert.equal(r.counts.block,1);assert.equal(r.rows[0].stock_ref,"FR-1");}
});
test("missing, stale, unknown and inactive never assert availability or sale",()=>{
 for(const change of [d=>d.observations.pop(),d=>d.observations[3].status="inactive",d=>d.observations[3].status="unknown",d=>d.observations[3].observed_at=old]){
  const d=data();change(d);const r=reconcileChannels(d,now);assert.equal(r.counts.review,1);assert.equal(r.counts.block,0);
 }
});
test("unmapped observations globally flag incomplete coverage",()=>{
 const d=data();d.observations.push({channel:"ebay",listing_id:"333",status:"sold",observed_at:recent,evidence_ref:"synthetic export"});
 const r=reconcileChannels(d,now);assert.equal(r.issues.length,1);assert.equal(r.counts.review,2);
});
test("duplicate physical/mapping/observation identities and incorrect linkage fail closed",()=>{
 for(const change of [d=>d.registry.push({...d.registry[0]}),d=>d.registry[1].product_id="p1",d=>d.mappings.push({...d.mappings[0]}),d=>d.observations.push({...d.observations[0]}),d=>d.mappings[0].product_id="p2",d=>d.observations[0].observed_at="2026-02-31T10:00:00Z",d=>d.observations[0].observed_at="2027-01-01T00:00:00Z"]){
 const d=data();change(d);assert.throws(()=>reconcileChannels(d,now));}
});
test("unverified or unlinked stock is not reported clear",()=>{
 const d=data();d.registry[0].status="unverified";d.registry[0].first_verified_at=null;
 const r=reconcileChannels(d,now);assert.equal(r.counts.review,1);
 const noMapping=data();noMapping.mappings=[];noMapping.observations=[];
 assert.equal(reconcileChannels(noMapping,now).counts.review,2);
});
