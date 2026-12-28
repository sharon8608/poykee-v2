import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {reviewedCrop,fullCrop,cropAspect,scaleForRoom,SAMPLE_WALL_WIDTH_CM,SAMPLE_REFERENCE_CM,SAMPLE_REFERENCE_FRACTION,SAMPLE_ASPECT,demoPosition,wallWidthFromReference,estimatedCrop} from "../src/lib/room-geometry.ts";
import {curate,parseCuration} from "../src/lib/concierge/curation.ts";
import {newMatchIds,savedSearchMatches} from "../src/lib/concierge/match-alerts.ts";
import {fingerprint,merchantItems,merchantXml} from "../src/lib/merchant/feed.ts";
const work=(id,price,description="Oil on canvas\n20 x 25 cm",extra={})=>({id,slug:id,name:"Antique Landscape Painting "+id,description,price,inventory:1,visible:true,collection:["19th Paintings"],sku:id,imageUrls:["https://i.ebayimg.com/test.jpg"],...extra});
test("exact artwork image has non-destructive oval mask and is scaled to furniture reference",()=>{
 const mask=reviewedCrop("https://static.wixstatic.com/media/6def76_ae75c78f744b45c08d160fa9bb5eca07~mv2.jpg");
 assert.equal(mask.shape,"oval");assert.ok(mask.top>.05);assert.equal(reviewedCrop("https://static.wixstatic.com/media/another.jpg"),null);
 const a=cropAspect(4284/5740,mask),s=scaleForRoom({first:53,second:39},a,SAMPLE_WALL_WIDTH_CM,SAMPLE_ASPECT);
 assert.ok(s.width>12&&s.width<19);assert.ok(Math.abs(s.height-53/SAMPLE_WALL_WIDTH_CM*SAMPLE_ASPECT*100)<.01);
 assert.ok(demoPosition(s.height)+s.height/2<68.1);
 assert.equal(scaleForRoom(null,a,SAMPLE_WALL_WIDTH_CM,SAMPLE_ASPECT).physical,false);
 assert.ok(Math.abs(SAMPLE_WALL_WIDTH_CM*SAMPLE_REFERENCE_FRACTION-SAMPLE_REFERENCE_CM)<.01);
});
test("own-room calibration uses two endpoints and a known reference, not arbitrary size",()=>{
 assert.equal(wallWidthFromReference([{x:.25,y:.6},{x:.75,y:.6}],150,4/3),300);
 assert.equal(wallWidthFromReference([{x:.25,y:.6},{x:.251,y:.6}],150,4/3),null);
 assert.equal(wallWidthFromReference([{x:.1,y:.2}],100,4/3),null);
 assert.equal(scaleForRoom({first:50,second:40},.8,300,4/3).physical,true);
});
test("suggest crop only for clear silhouette; white background is not copied as art",()=>{
 const w=160,h=200,pixels=new Uint8ClampedArray(w*h*4).fill(255);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(((x-80)/61)**2+((y-100)/82)**2<1){const i=(y*w+x)*4;pixels[i]=60;pixels[i+1]=70;pixels[i+2]=55;}}
 const crop=estimatedCrop(pixels,w,h);assert.ok(crop);assert.equal(crop.shape,"oval");assert.ok(crop.left>.08);assert.ok(crop.top>.04);
 assert.equal(estimatedCrop(new Uint8ClampedArray(w*h*4).fill(255),w,h),null);
});
test("curation maximizes requested count without exceeding total budget or including hidden works",()=>{
 const input=parseCuration({q:"Landscape",type:"paintings",quantity:"3",total:"300",per:"150",size:"30",unit:"cm"});
 assert.ok(input);
 const result=curate([work("a",150),work("b",110),work("c",95),work("d",90),work("large",5,"100 x 100 cm"),work("hidden",1,"10 x 10 cm",{visible:false})],input);
 assert.equal(result.works.length,3);assert.ok(result.totalCents<=30000);assert.equal(result.works.some(p=>p.id==="large"||p.id==="hidden"),false);
 assert.equal(parseCuration({q:"Landscape",quantity:"99",total:"300"}),null);
});
test("saved match alerts compare unique actual catalogue IDs",()=>{
 assert.deepEqual(newMatchIds(["a","b","b","c"],["a"]),["b","c"]);
 const matches=savedSearchMatches([work("a",100),work("b",200),work("c",90,"10 x 10 cm",{visible:false})],{id:"s",label:"Landscapes",query:"Landscape",art_type:"paintings",max_usd_cents:15000,created_at:"2026-12-28"});
 assert.deepEqual(matches.map(p=>p.id),["a"]);
});
test("merchant feed requires exact current fingerprint and individual approval",()=>{
 const p=work("a",125,"Oil on canvas & signed");
 const approval={product_id:p.id,fingerprint:fingerprint(p),condition:"used",identifiers_absent:true};
 assert.equal(merchantItems([p],[]).length,0);assert.equal(merchantItems([{...p,price:126}],[approval]).length,0);assert.equal(merchantItems([{...p,inventory:0}],[approval]).length,0);
 const xml=merchantXml([p],[approval]);assert.match(xml,/125.00 USD/);assert.match(xml,/in_stock/);assert.match(xml,/&amp; signed/);assert.match(xml,/identifier_exists>no/);
});
test("merchant feed and purchase history read only approved owner / verified stock, and crop is non-destructive",()=>{
 const store=fs.readFileSync(new URL("../src/lib/merchant/store.ts",import.meta.url),"utf8"),orders=fs.readFileSync(new URL("../src/lib/checkout/trade-history.ts",import.meta.url),"utf8");
 assert.match(store,/!r.feed\|\|!r.verified\|\|!r.checkout\|\|!r.policies/);assert.match(store,/await requireAdmin/);
 assert.match(orders,/eq\("owner_id",actor.id\).eq\("profile","trade"\)/);
 assert.doesNotMatch(orders,/select\([^\n]*(payment_reference|delivery|paypal_order_id|bank_)/);
 const room=fs.readFileSync(new URL("../src/components/RoomPreview.tsx",import.meta.url),"utf8");
 assert.match(room,/CroppedArtwork/);assert.match(room,/wallWidthFromReference/);assert.match(room,/URL.createObjectURL/);
});
