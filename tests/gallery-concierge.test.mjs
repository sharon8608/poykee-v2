import test from "node:test";
import assert from "node:assert/strict";
import {formatDescription,recordedDimensions,catalogQuality} from "../src/lib/catalog-quality.ts";
import {weeklySelection} from "../src/lib/weekly-selection.ts";
import {converse} from "../src/lib/concierge/conversation.ts";

const work=(id,name,collection,extras={})=>({id,slug:id,name,collection:[collection],price:250,inventory:1,visible:true,description:"Oil on canvas\n34 x 24 cmsignedholes",imageUrls:["https://i.ebayimg.com/example.jpg"],sku:"ref",...extras});
test("legacy field boundaries retain all facts and fix glued condition descriptions",()=>{
  assert.equal(formatDescription("Oil on canvas\n53 x 39 cmscratches"),"Oil on canvas\n53 x 39 cm\nscratches");
  assert.equal(formatDescription("Oil on canvassigned34 x 24 cmsignedholes"),"Oil on canvas\nsigned\n34 x 24 cm\nsigned\nholes");
  assert.equal(formatDescription("Oil on wood21.5 x 27 cm\ncut"),"Oil on wood\n21.5 x 27 cm\ncut");
  assert.equal(recordedDimensions(formatDescription("34 x 24 cmsignedholes")),"34 × 24 cm");
  assert.equal(formatDescription("Unsigned painting"),"Unsigned painting");
});
test("only the exact dated Acropolis and visually confirmed Lambert records are corrected",()=>{
  const sunset=catalogQuality(work("55adb776-b6fc-4883-bc0e-29b183e87ac3","19th century landscape","19th Paintings",{description:"Oil on canvasH. Spreeuwenberg, 1914 Antwerp30 x 53.5 cm / 11.81 x 21.06 inchestears, indentation"}));
  assert.match(sunset.name,/1914/);assert.deepEqual(sunset.collection,["20th Paintings"]);
  const lambert=catalogQuality(work("01cd7a07-0256-458e-bebd-f7540ae17995","Still life","20th Paintings"));
  assert.match(lambert.name,/Village Street/);assert.equal(lambert.sku,"ref");assert.doesNotMatch(lambert.collection.join(" "),/still life/i);
  assert.equal(catalogQuality(work("other","Still life","19th Paintings")).name,"Still life");
});
test("weekly selection is stable, unique, six categories and rotates where alternatives exist",()=>{
  const items=["Landscapes Paintings","Portraits Paintings","Still Life Paintings","Drawings","Prints","Photography"].flatMap((category,i)=>[0,1,2].map(j=>work(i+"-"+j,category,category)));
  const a=weeklySelection(items,new Date("2026-12-28T00:00:00Z")),b=weeklySelection(items,new Date("2027-01-03T23:59:00Z")),c=weeklySelection(items,new Date("2027-01-04T00:00:00Z"));
  assert.equal(a.length,6);assert.equal(new Set(a.map(w=>w.product.id)).size,6);assert.deepEqual(a,b);assert.notDeepEqual(a,c);assert.deepEqual(weeklySelection(items.filter(w=>w.id==="0-0")).map(w=>w.product.id),["0-0"]);
});
test("catalogue assistant searches without claiming verified stock or enabling offers",()=>{
  const p=work("religion","Madonna and Child","Paintings");
  const args={products:[p],facts:[],lang:"en",negotiationEnabled:true,verified:false};
  const result=converse({...args,messages:["Religious paintings under $400"],focusId:null});
  assert.equal(result.count,1);assert.match(result.text,/published catalogue/);assert.equal(result.offerAvailable,false);assert.equal(result.artworks[0].dimensions,"13.39 × 9.45 in");
  const offer=converse({...args,messages:["can I make an offer"],focusId:p.id});
  assert.equal(offer.offerAvailable,false);assert.equal(offer.contact,true);
  const detail=converse({...args,messages:["dimensions"],focusId:p.id});assert.match(detail.text,/Physical availability must be confirmed/);
});

import {legacySlugCandidates} from "../src/lib/legacy-url.ts";
test("only exact and accent-normalized legacy slugs are eligible for a redirect",()=>{
  assert.deepEqual(legacySlugCandidates("painting-moored-boats-by-eugène-penot-1854"),["painting-moored-boats-by-eugène-penot-1854","painting-moored-boats-by-eugene-penot-1854"]);
  assert.deepEqual(legacySlugCandidates("antique-painting"),["antique-painting"]);
  for(const slug of ["../private","a/b","https://evil.example","a?x=y",""])assert.deepEqual(legacySlugCandidates(slug),[]);
});
