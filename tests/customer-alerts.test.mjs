import test from "node:test";
import assert from "node:assert/strict";
import {purchaseCriteria,customerRecommendations} from "../src/lib/customers/recommend.ts";
import {weekKey,planDigest,digestMessage} from "../src/lib/alerts/digest.ts";
const work=(id,title,collection,extra={})=>({id,slug:id,name:title,description:"Original work",imageUrls:["https://example.com/a.jpg"],collection,sku:id,price:100,visible:true,inventory:1,...extra});
const painting=work("a","Landscape painting",["19th Paintings"]),marine=work("b","Marine drawing",["19th Drawings"]),japan=work("c","Japanese woodblock print",["Prints"]),france=work("d","French engraving",["Prints"]);
test("Purchase history is mapped conservatively and Japanese preference is specific",()=>{
 assert.deepEqual(purchaseCriteria("bijoux"),[]);
 assert.equal(purchaseCriteria("dessin ancien")[0].type,"drawings");
 assert.deepEqual(customerRecommendations([painting,marine,japan,france],["estampe Japan"]).map(x=>x.work.id),["c"]);
 assert.deepEqual(customerRecommendations([painting,marine,japan],["dessin marine"]).map(x=>x.work.id),["b"]);
});
test("Suggestions exclude sold or invisible works, deduplicate histories",()=>{
 assert.equal(customerRecommendations([painting,{...marine,inventory:0}],["dessin marine"]).length,0);
 assert.equal(customerRecommendations([marine],["dessin ancien","dessin ancien","dessin marine"])[0].reasons.length,2);
 assert.equal(customerRecommendations([{...painting,visible:false}],["peinture ancienne"]).length,0);
});
const search={id:"saved1",label:"Paintings",query:"",art_type:"paintings",max_usd_cents:20000,created_at:"2026-12-28"};
test("Alerts establish a silent first baseline, then only new verified matching products",()=>{
 let plan=planDigest([painting],[search],{});
 assert.deepEqual(plan.works,[]);assert.deepEqual(plan.baseline.saved1,["a"]);
 const second=work("new","Landscape painting 2",["Paintings"]);
 plan=planDigest([painting,second,{...work("sold","Unavailable",["Paintings"]),inventory:0},marine],[search],plan.baseline);
 assert.deepEqual(plan.works.map(p=>p.id),["new"]);
 assert.deepEqual(planDigest([painting,second],[search],plan.afterSend).works,[]);
});
test("Weekly digest limits unique results, preserves unsent matches and unsub URL",()=>{
 const works=Array.from({length:8},(_,i)=>work(String(i),"Painting "+i,["Paintings"]));
 const other={...search,id:"saved2"};
 const plan=planDigest(works,[search,other],{saved1:[],saved2:[]});
 assert.equal(plan.works.length,6);assert.equal(new Set(plan.works.map(w=>w.id)).size,6);
 assert.equal(planDigest(works,[search,other],plan.afterSend).works.length,2);
 assert.equal(weekKey(new Date("2026-12-28T15:00:00Z")),"2026-12-28");
 assert.equal(weekKey(new Date("2027-01-03T00:00:00Z")),"2026-12-28");
 assert.match(digestMessage(works.slice(0,1),"fr","token").text,/Se désabonner/);
});
test("Explicit nineteenth-century interests do not match a twentieth-century work",()=>{
 const nineteenth=work("19","Landscape",["19th Paintings"]);
 const twentieth=work("20","Landscape",["20th Paintings"]);
 assert.deepEqual(customerRecommendations([nineteenth,twentieth],["peinture ancienne XIXème"]).map(x=>x.work.id),["19"]);
});
test("Imported photo contacts get photographic works only, with process and location matching",()=>{
 const japanPhoto=work("photo-japan","Albumen photograph of Mount Fuji",["Photographs; Travel"],{description:"Vintage albumen print, Japan"});
 const japanPrint=work("print-japan","Japanese woodblock print",["Prints"],{description:"Japan albumen photograph referenced"});
 const egyptPhoto=work("photo-egypt","Albumen photograph of Cairo",["Photographs"],{description:"Egypt"});
 const cdv=work("cdv","CDV portrait of a ballet dancer",["CDV / CABINET CARDS"]);
 const results=customerRecommendations([japanPhoto,japanPrint,egyptPhoto,cdv],["Photographie — Japan, Fuji, albumen print"]);
 assert.deepEqual(results.map(x=>x.work.id),["photo-japan"]);
 assert.deepEqual(customerRecommendations([japanPhoto,japanPrint,egyptPhoto,cdv],["Photographie — CDV opera ballet"]).map(x=>x.work.id),["cdv"]);
 assert.equal(customerRecommendations([japanPrint],["Photographie — préférence générale"]).length,0);
});
