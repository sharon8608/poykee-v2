import test from "node:test";
import assert from "node:assert/strict";
import {converse,validateMessages} from "../src/lib/concierge/conversation.ts";
const p=(id,name,price,collection=["Paintings"])=>({id,slug:id,name,description:name,imageUrls:["https://i.ebayimg.com/test.jpg"],collection,sku:id,price,visible:true,inventory:1});
const products=[p("a","Religious Madonna",150),p("b","Religious Christ",350),p("c","Portrait",220),p("d","Religious drawing",100,["Drawings"]),p("e","Religious painting",80)];
const facts=[{product_id:"a",width_cm:15,height_cm:20,technique:"Oil on paper",artist:null,period:"19th century",subject:"Madonna"},{product_id:"b",width_cm:40,height_cm:30,technique:null,artist:null,period:null,subject:"Christ"}];
const call=(messages,o={})=>converse({messages,focusId:null,products,facts,lang:"en",negotiationEnabled:false,...o});
test("search remembers topic and narrows budgets; inclusive vs exclusive independent",()=>{
 assert.deepEqual(call(["Religious paintings under $400","under $200"]).artworks.map(w=>w.id).sort(),["a","e"]);
 assert.deepEqual(call(["Religious paintings","only drawings"]).artworks.map(w=>w.id),["d"]);
});
test("dimensions filter uses known metadata only, cm and inches",()=>{
 assert.deepEqual(call(["Religious paintings","maximum 8 x 10 inches"]).artworks.map(w=>w.id),["a"]);
});
test("unverified stock or unavailable catalog does not offer products",()=>{
 assert.equal(call(["Religious paintings"],{products:null}).kind,"unavailable");
 assert.deepEqual(call(["Religious paintings"],{products:[]}).artworks,[]);
 assert.equal(call(["Religious paintings"],{products:[{...products[0],inventory:0}]}).count,0);
});
test("answers on exact selection only; missing facts and private data are never inferred",()=>{
 assert.equal(call(["Dimensions?"],{focusId:"forged"}).kind,"clarify");
 const r=call(["Dimensions?"],{focusId:"a"});assert.match(r.text,/15 × 20 cm/);assert.match(r.text,/Not documented/);assert.doesNotMatch(JSON.stringify(r),/floor|stock_ref|storage/i);
 assert.equal(call(["Condition?"],{focusId:"a"}).kind,"contact");
});
test("offer handoff does not accept a price or expose floors",()=>{
 assert.equal(call(["Can I make an offer?"],{focusId:"a"}).offerAvailable,false);
 assert.equal(call(["Can I make an offer?"],{focusId:"a",negotiationEnabled:true}).offerAvailable,true);
 assert.equal(call(["Religious paintings below 300 euros"]).kind,"clarify");
 assert.equal(validateMessages(["x".repeat(241)]),null);assert.equal(validateMessages(["valid"])[0],"valid");
});
