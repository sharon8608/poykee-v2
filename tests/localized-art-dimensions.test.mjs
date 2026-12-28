import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {localizeDimensions,documentedSizeCm,formatSizeCm} from "../src/lib/dimensions.ts";
import {filterCatalog,maxSizeCm} from "../src/lib/catalog-filters.ts";
import {converse} from "../src/lib/concierge/conversation.ts";
import {collectionMatching} from "../src/lib/seo-collections.ts";
const work=(id,description,price=150)=>({id,slug:id,name:"Antique Landscape Painting",description,price,inventory:1,visible:true,collection:["19th Paintings"],sku:id,imageUrls:["https://i.ebayimg.com/test.jpg"]});
test("dimensions are converted consistently and equivalent duplicate measurements collapse",()=>{
  const raw="Oil on canvas\n43 x 31.5 cm / 16.92 x 12.40 inches\nsigned, scratches";
  assert.equal(localizeDimensions(raw,"en"),"Oil on canvas\n16.93 × 12.4 in\nsigned, scratches");
  assert.equal(localizeDimensions(raw,"fr"),"Oil on canvas\n43 × 31,5 cm\nsigned, scratches");
  assert.equal(localizeDimensions("4 x 5 inches","fr"),"10,16 × 12,7 cm");
  assert.equal(localizeDimensions("30 cm x 40 cm","en"),"11.81 × 15.75 in");
  assert.equal(localizeDimensions("Oil on board, 1904 and unsigned","en"),"Oil on board, 1904 and unsigned");
  assert.equal(localizeDimensions("Diameter 12 cm","en"),"Diameter 4.72 in");
  assert.equal(localizeDimensions("162 x 105 mm","fr"),"16,2 × 10,5 cm");
  assert.equal(localizeDimensions("162 x 105 mm","en"),"6.38 × 4.13 in");
});
test("ambiguous dimensions are never silently used for filters or confirmation",()=>{
  const conflicting="24 x 30 cm / 2 x 3 inches";
  assert.equal(documentedSizeCm(conflicting),null);
  assert.equal(documentedSizeCm("Unframed 20 x 30 cm, framed 25 x 35 cm"),null);
  assert.equal(documentedSizeCm("signed 1904"),null);
  assert.deepEqual(documentedSizeCm("10 x 12 in."),{first:25.4,second:30.48});
  assert.match(localizeDimensions(conflicting,"en"),/9.45 × 11.81 in \/ 2 × 3 in/);
  assert.equal(formatSizeCm({first:53,second:39},"en"),"20.87 × 15.35 in");
});
test("size and price filters preserve unknown data and use normalized measurement thresholds",()=>{
 const a=work("a","Oil on canvas\n20 x 25 cm",160),b=work("b","Oil on canvas\n9 x 11 inches",120),c=work("c","Dimensions unknown",100),d=work("d","Oil on canvas\n20 x 24 cm / 9 x 11 inches",50);
 const all=[a,b,c,d];
 assert.equal(maxSizeCm("10","in"),25.4);
 assert.equal(maxSizeCm("25,4","cm"),25.4);
 assert.deepEqual(filterCatalog(all,"","",null,null,25.4).map(x=>x.id),["a"]);
 assert.deepEqual(filterCatalog(all,"","",null,null,null,"price-asc").map(x=>x.id),["d","c","b","a"]);
 assert.deepEqual(filterCatalog(all,"","",null,null,null,"size-asc").slice(0,2).map(x=>x.id),["a","b"]);
 assert.equal(collectionMatching(a,"small"),true);
 assert.equal(collectionMatching(d,"small"),false);
 assert.equal(collectionMatching(a,"budget200"),true);
});
test("concierge uses locale units and catalogue dimensions even when structured metadata is absent",()=>{
 const a=work("a","Oil on canvas\n20 x 25 cm"),b=work("b","Oil on canvas\n35 x 40 cm");
 const base={products:[a,b],facts:[],focusId:null,verified:false,negotiationEnabled:false};
 const en=converse({...base,lang:"en",messages:["Landscape maximum 10 x 12 inches"]});
 assert.equal(en.count,1);assert.equal(en.artworks[0].dimensions,"7.87 × 9.84 in");assert.match(en.text,/10 × 12 in/);
 const fr=converse({...base,lang:"fr",messages:["Paysage maximum 25 x 30 cm"]});
 assert.equal(fr.count,1);assert.equal(fr.artworks[0].dimensions,"20 × 25 cm");
});
test("a photoreal background is bundled and camera selection remains local",()=>{
 const source=fs.readFileSync(new URL("../src/components/RoomPreview.tsx",import.meta.url),"utf8");
 assert.match(source,/heritage-living-room.webp/);
 assert.ok(fs.statSync(new URL("../public/interiors/heritage-living-room.webp",import.meta.url)).size>15000);
 assert.doesNotMatch(source,/bg-gradient-to-br|fetch\(|XMLHttpRequest/);
 assert.match(source,/capture="environment"/);
});
