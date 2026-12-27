import test from "node:test";
import assert from "node:assert/strict";
import {validateNegotiationInput,parseDiscountSchedule,validSchedule,decideNegotiation,amountValid} from "../src/lib/concierge/negotiation-model.ts";
import {actorFromVerifiedUser} from "../src/lib/auth/roles.ts";
const sessionId="11111111-1111-4111-8111-111111111111",key="22222222-2222-4222-8222-222222222222";
const input={action:"offer",key,sessionId:null,revision:0,ids:["work-b","work-a"],currency:"USD",amount:"125.25",separate:true};
const model={currency:"USD",auto:true,autoQuote:false,fresh:true,unchanged:true,listCents:60000,floorCents:36000,offerCents:30000,schedule:[1000,2000,3000],round:1,previousCounter:null,quotaAvailable:true};
const review={reply:"review",counterCents:null};

test("retail account requires verified email and explicit trusted role; no implicit trade privilege",()=>{
  const user={id:sessionId,email:"buyer@example.invalid",email_confirmed_at:"2026-12-27",app_metadata:{poykee_role:"buyer",poykee_buyer_active:true}};
  assert.equal(actorFromVerifiedUser(user,{}).role,"buyer");
  assert.equal(actorFromVerifiedUser({...user,app_metadata:{},user_metadata:user.app_metadata},{}),null);
  assert.equal(actorFromVerifiedUser({...user,app_metadata:{...user.app_metadata,poykee_buyer_active:"true"}},{}),null);
  assert.equal(actorFromVerifiedUser({...user,email_confirmed_at:null},{}),null);
  assert.equal(actorFromVerifiedUser(user,{adminIds:sessionId}).role,"admin");
});
test("canonical immutable selection, exact cents, explicit exclusions, idempotency required",()=>{
  const result=validateNegotiationInput(input);
  assert.equal(result.offerCents,12525);
  assert.deepEqual(result.ids,["work-a","work-b"]);
  assert.equal(result.sessionId,null);
  assert.equal(validateNegotiationInput({...input,currency:"EUR"}).currency,"EUR");
  assert.equal(validateNegotiationInput({...input,sessionId,revision:1}).revision,1);
});
test("reject forged price, floor, owner, privilege, counter, quote, extra IDs and bad revision",()=>{
  const invalid=[{...input,owner_id:sessionId},{...input,profile:"trade"},{...input,floorCents:100},{...input,listCents:500},{...input,auto:true},{...input,quote_cents:1},{...input,ids:["work-a","work-a"]},{...input,ids:Array.from({length:13},(_,i)=>"work-"+i)},{...input,ids:[".."]},{...input,ids:[]},{...input,sessionId,revision:0},{...input,revision:1},{...input,key:"bad"},{...input,separate:false},{...input,amount:"1e2"},{...input,amount:"0"},{...input,amount:"1000000.01"},{...input,currency:"GBP"}];
  for(const v of invalid)assert.equal(validateNegotiationInput(v),null,JSON.stringify(v));
});
test("purchase request accepts no supplied amount, user identity, or payment data",()=>{
  assert.deepEqual(validateNegotiationInput({action:"proceed",sessionId,revision:4}),{action:"proceed",sessionId,revision:4});
  for(const extra of [{quote_cents:1},{owner_id:key},{currency:"USD"},{paymentMethod:"card"}])
    assert.equal(validateNegotiationInput({action:"proceed",sessionId,revision:4,...extra}),null);
});
test("owner configures explicit ascending 1–3 rounds without invented defaults",()=>{
  assert.deepEqual(parseDiscountSchedule("5, 12.5, 20"),[500,1250,2000]);
  assert.deepEqual(parseDiscountSchedule("0"),[0]);
  for(const text of ["","5,5","20,10","5,10,15,20","-5","91","100","5,","5.111","abc","5%","Infinity"])assert.equal(parseDiscountSchedule(text),null,text);
  assert.equal(validSchedule([500,1000,1500]),true);
  assert.equal(validSchedule([500,,1500]),false); // sparse values cannot form a valid ladder
  assert.equal(amountValid(1),true);assert.equal(amountValid(0),false);assert.equal(amountValid(1.1),false);
});
test("trade lot example: fixed staged counter independent of buyer offer or secret floor",()=>{
  assert.deepEqual(decideNegotiation(model),{reply:"countered",counterCents:54000});
  assert.deepEqual(decideNegotiation({...model,offerCents:1000,floorCents:49000}),{reply:"countered",counterCents:54000});
  assert.deepEqual(decideNegotiation({...model,round:2,previousCounter:54000,offerCents:40000}),{reply:"countered",counterCents:48000});
  assert.deepEqual(decideNegotiation({...model,round:3,previousCounter:48000,offerCents:41000}),{reply:"countered",counterCents:42000});
});
test("never counter at an inferred floor; missing or too-high floor goes to generic review",()=>{
  for(const floorCents of [null,0,54001,60000])assert.deepEqual(decideNegotiation({...model,floorCents}),review);
  for(const floorCents of [1,36000,53999,54000])assert.deepEqual(decideNegotiation({...model,floorCents}),{reply:"countered",counterCents:54000});
});
test("disabled rules, stale stock, changed policy/identity, quota, foreign currency, exhausted rounds all review",()=>{
  for(const change of [{auto:false},{fresh:false},{unchanged:false},{quotaAvailable:false},{currency:"EUR"},{round:5},{round:0},{schedule:[]},{schedule:[1000,500]},{listCents:0},{offerCents:0},{round:2,previousCounter:47000}])
    assert.deepEqual(decideNegotiation({...model,...change}),review,JSON.stringify(change));
});
test("qualifying buyer offer remains manual unless owner explicitly enables provisional quote",()=>{
  assert.deepEqual(decideNegotiation({...model,offerCents:54000}),review);
  assert.deepEqual(decideNegotiation({...model,autoQuote:true,offerCents:55000}),{reply:"quote",counterCents:55000});
  assert.deepEqual(decideNegotiation({...model,autoQuote:true,offerCents:65000}),review);
  assert.deepEqual(decideNegotiation({...model,autoQuote:true,offerCents:53999}),{reply:"countered",counterCents:54000});
  assert.deepEqual(decideNegotiation({...model,autoQuote:true,offerCents:55000,floorCents:55001}),review);
});
test("buyer can answer the last counter but cannot obtain another lower counter",()=>{
  assert.deepEqual(decideNegotiation({...model,round:4,previousCounter:42000,offerCents:41500,autoQuote:true}),review);
  assert.deepEqual(decideNegotiation({...model,round:4,previousCounter:42000,offerCents:42000,autoQuote:true}),{reply:"quote",counterCents:42000});
  assert.deepEqual(decideNegotiation({...model,round:4,previousCounter:42000,offerCents:42000,autoQuote:false}),review);
});
test("round UP to $5 without exceeding published list",()=>{
  assert.deepEqual(decideNegotiation({...model,listCents:12345,floorCents:9000,schedule:[1000],offerCents:1000}),{reply:"countered",counterCents:11500});
  assert.deepEqual(decideNegotiation({...model,listCents:12345,floorCents:9000,schedule:[0],offerCents:1000}),{reply:"countered",counterCents:12345});
});
test("property check: every returned amount is safe and never leaks private values or returns an order",()=>{
  let checks=0;
  for(let list=5000;list<=100000;list+=4875)for(let floor=100;floor<=list+100;floor+=1989)for(let step=1;step<=4;step++){
    const result=decideNegotiation({...model,listCents:list,floorCents:floor,offerCents:Math.max(1,Math.floor(list*.85)),round:step,previousCounter:step===4?Math.ceil(list*.7/500)*500:null,autoQuote:true});
    assert.deepEqual(Object.keys(result).sort(),["counterCents","reply"]);
    if(result.counterCents!==null){assert.ok(result.counterCents>=floor);assert.ok(result.counterCents<=list);}
    assert.ok(["review","countered","quote"].includes(result.reply));checks++;
  }
  assert.ok(checks>1000);
});
