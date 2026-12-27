import assert from "node:assert/strict";
import test from "node:test";
import { actorFromVerifiedUser } from "../src/lib/auth/roles.ts";
import { validateRequest, moneyToCents, validDraftReview, REQUEST_PUBLIC_FIELDS } from "../src/lib/concierge/request-model.ts";

const adminId="11111111-1111-4111-8111-111111111111";
const tradeId="22222222-2222-4222-8222-222222222222";
const requestKey="33333333-3333-4333-8333-333333333333";
const user=(id,email,meta={})=>({id,email,email_confirmed_at:"2026-12-26",app_metadata:meta});
const trade=user(tradeId,"trade@example.invalid",{poykee_role:"trade",poykee_trade_active:true});
const admin=user(adminId,"owner@example.invalid");
const config={adminIds:adminId,adminEmail:"owner@example.invalid"};
const form={business:"Fixture shop",country:"United States",website:"",quantity:"2",budget:"150.25",currency:"USD",interests:"Religious artwork",notes:""};
const input={requestKey,itemIds:["example-1"],form};

test("only verified and explicit admin allowlist is accepted",()=>{
 assert.equal(actorFromVerifiedUser(admin,config).role,"admin");
 assert.equal(actorFromVerifiedUser({...admin,email_confirmed_at:null},config),null);
 assert.equal(actorFromVerifiedUser(user(tradeId,admin.email),config),null);
 assert.equal(actorFromVerifiedUser(admin,{adminIds:"invalid-id",adminEmail:admin.email}),null);
 assert.equal(actorFromVerifiedUser(admin,{adminEmail:admin.email}).role,"admin");
 assert.equal(actorFromVerifiedUser(admin,{}),null);
});
test("merchants cannot become administrator using self-editable metadata",()=>{
 assert.equal(actorFromVerifiedUser(trade,config).role,"trade");
 assert.equal(actorFromVerifiedUser({...trade,user_metadata:{poykee_role:"admin"}},config).role,"trade");
 assert.equal(actorFromVerifiedUser({...trade,app_metadata:{poykee_role:"admin"}},config),null);
 assert.equal(actorFromVerifiedUser({...trade,app_metadata:{poykee_role:"trade",poykee_trade_active:false}},config),null);
});
test("non-approved and unverified accounts are rejected",()=>{
 assert.equal(actorFromVerifiedUser(user(tradeId,"test@example.invalid"),config),null);
 assert.equal(actorFromVerifiedUser({...trade,email_confirmed_at:null},config),null);
 assert.equal(actorFromVerifiedUser({...trade,id:"not-real"},config),null);
 assert.equal(actorFromVerifiedUser(null,config),null);
});
test("validation uses exact minor units and whitelists only buyer inputs",()=>{
 const result=validateRequest(input);
 assert.equal(result.form.budgetCents,15025);
 assert.equal(result.form.quantity,2);
 assert.deepEqual(result.itemIds,["example-1"]);
 assert.equal(moneyToCents("0.29"),29);
 assert.equal(moneyToCents("1000000"),100000000);
 for (const v of ["0","-5","1e3","1,200","1.234","1000001","Infinity"]) assert.equal(moneyToCents(v),null,v);
});
test("owner, price and status injection and invalid selections are rejected",()=>{
 for (const v of [{...input,owner_id:adminId},{...input,status:"closed"},{...input,items:[{id:"example-1",price:1}]},{...input,form:{...form,priceFloorCents:1}},{...input,itemIds:["example-1","example-1"]},{...input,itemIds:["?bad"]},{...input,itemIds:Array(13).fill("example-1")}]) assert.equal(validateRequest(v),null);
});
test("requests without any selected object or criteria, invalid quantities and budgets are rejected",()=>{
 for(const f of [{...form,quantity:"0"},{...form,quantity:"1.5"},{...form,budget:"-10"},{...form,currency:"ILS"},{...form,business:"  "}]) assert.equal(validateRequest({...input,form:f}),null);
 assert.equal(validateRequest({...input,itemIds:[],form:{...form,interests:"",notes:""}}),null);
});
test("internal draft reviewer validates private amounts and public DTO omits all confidential fields",()=>{
 assert.deepEqual(validDraftReview({notes:" Private review ",amount:"345.75",currency:"EUR"}),{notes:"Private review",draftAmountCents:34575,currency:"EUR"});
 assert.equal(validDraftReview({notes:"",amount:"-100",currency:"USD"}),null);
 for(const field of ["owner_id","client_request_key","contact_email","internal_notes","floor_cents","draft_amount_cents","reviewed_by"]) assert.ok(!REQUEST_PUBLIC_FIELDS.split(",").includes(field),field);
});

import { validateSavedSearch, savedSearchHref } from "../src/lib/concierge/saved-search.ts";
test("saved searches keep valid recurring interests and produce the original catalog filters",()=>{
 const result=validateSavedSearch({label:"Religious artwork",query:"Religious paintings under $400",type:"",max:""});
 assert.ok(result);
 assert.equal(savedSearchHref(result),"/find?q=Religious+paintings+under+%24400");
 assert.equal(validateSavedSearch({label:"Nudes",query:"",type:"drawings",max:"125.50"}).max_usd_cents,12550);
 for(const value of [{label:"Bad",query:"paintings under €500",type:"",max:""},{label:"Empty",query:"",type:"",max:""},{label:"Invalid",query:"portraits",type:"bad",max:""}])assert.equal(validateSavedSearch(value),null);
});
