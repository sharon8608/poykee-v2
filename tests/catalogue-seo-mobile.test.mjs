import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {formatDescription,catalogQuality,correctedCatalogueFacts} from "../src/lib/catalog-quality.ts";
import {catalogImageUrls} from "../src/lib/catalog-images.ts";
import {seoCollections,collectionMatching,selectCollection} from "../src/lib/seo-collections.ts";
const p=(name,more={})=>({id:"test",slug:"test",name,description:"Oil on canvas",collection:["19th Paintings"],price:200,visible:true,inventory:1,imageUrls:["https://i.ebayimg.com/test.jpg"],sku:"",...more});
test("plural inch, condition, and missing dimensions are normalized without inventing facts",()=>{
 assert.equal(formatDescription("Oil on canvas30 x 53.5 cm / 11.81 x 21.06 inchestears, indentation"),"Oil on canvas\n30 x 53.5 cm / 11.81 x 21.06 inches\ntears, indentation");
 assert.equal(formatDescription("Oil on papersigneddamaged"),"Oil on paper\nsigned\ndamaged");
 assert.equal(formatDescription("Pencil on paper? cmunsigned"),"Pencil on paper\nDimensions to confirm\nunsigned");
});
test("exact date classification correction preserves record and slug",()=>{
 const w=catalogQuality(p("Signed oil painting 1888",{id:"a49f371f-55b5-4136-a9a7-fd1123e8fea3",collection:["20th Paintings"]}));
 assert.deepEqual(w.collection,["19th Paintings"]);assert.equal(w.slug,"test");assert.equal(correctedCatalogueFacts(w).period,"1888");
});
test("Wix raw and delimited originals resolve precisely with strict URL allow-list",()=>{
 const ids=["6def76_0123456789abcdef0123456789abcdef~mv2.jpg","6def76_abcdef0123456789abcdef0123456789~mv2.png"];
 assert.deepEqual(catalogImageUrls(ids.join(";")),ids.map(i=>"https://static.wixstatic.com/media/"+i));
 assert.deepEqual(catalogImageUrls("wix:image://v1/"+ids[0]+"/photo.jpg#originWidth=100"),["https://static.wixstatic.com/media/"+ids[0]]);
 assert.deepEqual(catalogImageUrls("https://evil.example/a.jpg"),[]);
});
test("SEO collections exclude nonpublic items and misleading subjects",()=>{
 assert.equal(collectionMatching(p("Painting Landscape Paris"),"french"),true);
 assert.equal(collectionMatching(p("Nice landscape painting"),"french"),false);
 assert.equal(collectionMatching(p("Painting Landscape Saint Tropez"),"religious"),false);
 assert.equal(collectionMatching(p("Madonna and Child"),"religious"),true);
 assert.equal(collectionMatching(p("Landscape",{price:400}),"budget"),false);
 assert.equal(collectionMatching(p("Landscape",{inventory:0}),"trade"),false);
 assert.equal(collectionMatching(p("Portrait",{visible:false}),"portrait"),false);
 assert.equal(collectionMatching(p("Pencil drawing landscape",{description:"Pencil on paper"}),"landscape"),false);
 assert.equal(selectCollection([p("Landscape B"),p("Landscape A")],"landscape")[0].name,"Landscape A");
 assert.equal(new Set(seoCollections.map(c=>c.slug)).size,10);assert.ok(seoCollections.every(c=>c.en.guide&&c.fr.guide));
});
test("room preview provides separate rear-camera/gallery choices and local-only processing",()=>{
 const source=fs.readFileSync(new URL("../src/components/RoomPreview.tsx",import.meta.url),"utf8");
 assert.match(source,/capture="environment"/);assert.match(source,/galleryInput/);assert.match(source,/URL\.createObjectURL/);assert.match(source,/URL\.revokeObjectURL/);assert.doesNotMatch(source,/fetch\(|FormData|XMLHttpRequest/);assert.match(source,/setPointerCapture/);
});
