import test from "node:test";
import assert from "node:assert/strict";
import {parseCaptureNotice,reconcileCaptureNotice} from "../src/lib/checkout/webhook-model.ts";
const event={id:"WH-SYNTHETIC",event_type:"PAYMENT.CAPTURE.COMPLETED",resource:{id:"CAPTURE1",amount:{value:"1.00",currency_code:"USD"},supplementary_data:{related_ids:{order_id:"ORDER1"}}}};
const headers=()=>new Headers({"paypal-auth-algo":"SHA256withRSA","paypal-cert-url":"https://api.paypal.com/v1/notifications/certs/CERT123","paypal-transmission-id":"TRANS123","paypal-transmission-sig":"c2lnbmF0dXJl","paypal-transmission-time":"2026-12-27T00:00:00Z"});
const notice=parseCaptureNotice(event,headers(),"WEBHOOK1");
const order={id:"11111111-1111-4111-8111-111111111111",owner_id:"22222222-2222-4222-8222-222222222222",method:"paypal",paypal_order_id:"ORDER1",currency:"USD",total_cents:40000,artwork_cents:38000,shipping_cents:2000,tax_cents:0,delivery:{name:"Synthetic",line1:"1 Test Street",line2:"",city:"New York",region:"NY",postal:"10001",country:"US"}};
test("capture notices preserve original event for provider signature verification and identify only provider order/capture",()=>{
  assert.equal(notice.orderId,"ORDER1");assert.equal(notice.captureId,"CAPTURE1");assert.deepEqual(notice.verification.webhook_event,event);
  for(const type of ["PAYMENT.CAPTURE.REFUNDED","PAYMENT.CAPTURE.PENDING","CHECKOUT.ORDER.APPROVED","PAYMENT.CAPTURE.DENIED"])assert.equal(parseCaptureNotice({...event,event_type:type},headers(),"WEBHOOK1"),"ignored");
});
test("malformed or unsigned completion and off-provider cert URL are rejected",()=>{
  assert.equal(parseCaptureNotice(event,new Headers(),"WEBHOOK1"),null);
  for(const url of ["http://api.paypal.com/v1/notifications/certs/CERT123","https://api.paypal.com.evil.invalid/v1/notifications/certs/CERT123","https://api.paypal.com/v1/other","https://127.0.0.1/","https://api.paypal.com/v1/notifications/certs/CERT123?x=1"]){
    const h=headers();h.set("paypal-cert-url",url);assert.equal(parseCaptureNotice(event,h,"WEBHOOK1"),null);
  }
  assert.equal(parseCaptureNotice({...event,resource:{id:"CAPTURE1"}},headers(),"WEBHOOK1"),null);
});
test("signature failure cannot access private order or call settlement",async()=>{
  const never=()=>{throw Error("must not call");};
  assert.equal(await reconcileCaptureNotice(notice,{verify:async()=>false,lookup:never,inspect:never,settle:never}),"invalid");
});
test("settlement uses independently fetched complete capture and immutable amount, not event amount",async()=>{
  const calls=[];
  const result=await reconcileCaptureNotice(notice,{verify:async()=>{calls.push("verify");return true;},lookup:async(id)=>{calls.push("lookup");assert.equal(id,"ORDER1");return order;},inspect:async(o,id)=>{calls.push("inspect");assert.equal(o.total_cents,40000);assert.equal(id,"ORDER1");return {kind:"completed",captureId:"CAPTURE1"};},settle:async(o,id)=>{calls.push("settle");assert.equal(o.total_cents,40000);assert.equal(id,"CAPTURE1");return true;}});
  assert.equal(result,"settled");assert.deepEqual(calls,["verify","lookup","inspect","settle"]);
});
test("unknown signed events ignore legacy/unmapped orders; uncertain and mismatched captures retry without settlement",async()=>{
  const base={verify:async()=>true,lookup:async()=>order,inspect:async()=>({kind:"completed",captureId:"CAPTURE1"}),settle:async()=>true};
  assert.equal(await reconcileCaptureNotice(notice,{...base,lookup:async()=>null}),"ignored");
  for(const inspect of [async()=>({kind:"pending",captureId:"CAPTURE1"}),async()=>({kind:"invalid"}),async()=>({kind:"completed",captureId:"OTHER"}),async()=>{throw Error("timeout");}]){
    let settled=false;assert.equal(await reconcileCaptureNotice(notice,{...base,inspect,settle:async()=>{settled=true;return true;}}),"retry");assert.equal(settled,false);
  }
  assert.equal(await reconcileCaptureNotice(notice,{...base,settle:async()=>false}),"retry");
});
