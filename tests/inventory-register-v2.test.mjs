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


test("autosave without schema changes only accepts dimensions, technique and period",()=>{
 for(const f of ["dimensions","technique","period"])assert.equal(validInlineField(f),true);
 for(const f of ["artist","ref","physical_reference","price","physical_availability_snapshot"])assert.equal(validInlineField(f),false);
 assert.equal(validInlineValue(""),false);
 assert.equal(validInlineValue("24 × 33 cm"),true);
 assert.equal(validInlineValue("a\u0000b"),false);
});
