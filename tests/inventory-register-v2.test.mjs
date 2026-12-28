import {test} from "node:test";
import assert from "node:assert/strict";
import {sameAdminOrigin,validField,validInlineField,validInlineValue,validRef} from "../src/lib/inventory/correction-model.ts";
import {checkedRegister,photoUrl,registerFilters,registerRpcStatus,registerUrl} from "../src/lib/inventory/register-v2.ts";

test("v2 retains scoped filters and rejects arbitrary correction references",()=>{
 const f=registerFilters({stock:"FR",folder:"Rouleaux",status:"unidentified",marketplace:"ebay",availability:"unconfirmed",missing:"technique",limit:"200"});
 assert.equal(f.folder,"Rouleaux");
 assert.match(registerUrl(f,2,"FRX-ABC"),/stock=FR.*folder=Rouleaux.*status=unidentified.*marketplace=ebay.*availability=unconfirmed.*ref=FRX-ABC/);
 assert.equal(registerFilters({status:"constructor",marketplace:"toString",availability:"available",ref:"<script>"}).ref,null);
 assert.equal(registerFilters({marketplace:"toString"}).marketplace,null);
 assert.equal(validField("dimensions"),true);
 assert.equal(validField("price"),false);
 assert.equal(validRef("Etsy 4626156387"),true);
});
test("CSRF requires exact same HTTPS origin, except loopback development",()=>{
 assert.equal(sameAdminOrigin("https://poykee.com","poykee.com"),true);
 assert.equal(sameAdminOrigin("http://127.0.0.1:45884","127.0.0.1:45884"),true);
 for(const bad of [null,"http://poykee.com","https://evil.example","https://poykee.com.evil.test","https://evil.example@poykee.com","https://poykee.com:400","https://poykee.com/x"]) assert.equal(sameAdminOrigin(bad,"poykee.com"),false);
});
test("only public trusted photo URLs and strict bounded inline JPEGs render",()=>{
 assert.equal(photoUrl("data:image/jpeg;base64,/9j/ABC="),"data:image/jpeg;base64,/9j/ABC=");
 assert.equal(photoUrl("https://i.ebayimg.com/images/g/Example/s-l140.webp"),"https://i.ebayimg.com/images/g/Example/s-l140.webp");
 assert.equal(photoUrl("https://abcd.supabase.co/storage/v1/object/public/product-images/example.jpg","abcd.supabase.co"),"https://abcd.supabase.co/storage/v1/object/public/product-images/example.jpg");
 for(const bad of ["data:image/svg+xml;base64,AAAA","data:image/jpeg;base64,AAAA","data:image/jpeg;base64,/9j/"+"A".repeat(20000),"https://i.ebayimg.com/images/g/Example/s-l1600.webp","https://i.ebayimg.com.evil/images/g/Example/s-l140.webp","https://private.invalid/x.jpg","file:///Users/example.jpg"])assert.equal(photoUrl(bad),null);
});
test("registry response protects photo and price field shapes",()=>{
 const valid={total:1,rows:[{ref:"FR-A",stock:"FR",missing:[],offers:[{canal:"ebay",id_offre:"42",prices:[{price:"450",currency:"EUR",date:"2026-12-27",source:"Seller Hub",scope:"unité"}]}],photos:[{url:"data:image/jpeg;base64,/9j/ABC=",source:"Miniature"}],readiness:"unidentified",availability:"unconfirmed",can_correct:false}]};
 assert.equal(checkedRegister(valid),valid);
 assert.equal(checkedRegister({total:1,rows:[{...valid.rows[0],photos:[{url:7}]}]}),null);
});

test("information to complete remains a private workflow filter, preserved in links",()=>{
 const f=registerFilters({status:"needs_information",stock:"IL"});
 assert.equal(f.status,"needs_information");
 assert.equal(registerRpcStatus(f.status),"identified");
 assert.match(registerUrl(f,2),/stock=IL.*status=needs_information/);
});


test("commercial filters survive pagination and reject unsupported state",()=>{
 const f=registerFilters({stock:"IL",commercialization:"physical_pending",missing:"physical_reference"});
 assert.equal(f.commercialization,"physical_pending");
 assert.equal(f.missing,"physical_reference");
 assert.match(registerUrl(f,2),/commercialization=physical_pending/);
 assert.equal(registerFilters({commercialization:"constructor"}).commercialization,null);
});
test("inline correction allowlist excludes immutable identity, prices and presence",()=>{
 for(const k of ["dimensions","technique","period","physical_reference"])assert.ok(validInlineField(k));
 for(const k of ["ref","price","available","product_id","physical_availability_snapshot","artist"])assert.equal(validInlineField(k),false);
 assert.ok(validInlineValue("23 × 28 cm"));
 assert.equal(validInlineValue(""),false);
 assert.equal(validInlineValue("a\u0000b"),false);
});

test("curated gallery enforces a 100-row ceiling for physical selection and preserves filter",()=>{
 const f=registerFilters({view:"gallery",stock:"IL",limit:"200",commercialization:"listing_found",stock_status:"to_verify"});
 assert.equal(f.limit,100);
 assert.equal(f.commercialization,"potential_unlisted");
 assert.equal(f.stockStatus,"to_verify");
 assert.match(registerUrl(f,2),/view=gallery/);
 assert.match(registerUrl(f,2),/stock_status=to_verify/);
});
