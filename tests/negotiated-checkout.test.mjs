import test from "node:test";
import assert from "node:assert/strict";
import {centsFromText,totalCents,parseDelivery,parseBank,parseCheckoutInput,paymentMethodAllowed} from "../src/lib/checkout/model.ts";
import {paymentReference,paypalCreatePayload,inspectPayPalOrder} from "../src/lib/checkout/paypal-model.ts";
const id="11111111-1111-4111-8111-111111111111",other="11111111-1111-4111-8111-111111111112";
const delivery={name:"Synthetic Buyer",line1:"1 Test Street",line2:"",city:"New York",region:"NY",postal:"10001",country:"US"};
const order={id,currency:"USD",artwork_cents:42000,shipping_cents:3500,tax_cents:1500,total_cents:47000,delivery};
const bank={beneficiary:"Synthetic Merchant",bank:"Synthetic Test Bank",account:"TEST0000000001",swift:"TESTUS00",routing:""};
const merchant="FIXTUREMERCHANT",provider="FAKEPAYPALORDER",capture="FAKECAPTURE";
function details(status="CREATED"){
  const payload=paypalCreatePayload(order);
  return {id:provider,intent:"CAPTURE",status,purchase_units:[{...payload.purchase_units[0],payee:{merchant_id:merchant}}]};
}
function completed(){
  const o=details("COMPLETED");
  o.purchase_units[0].payments={captures:[{id:capture,status:"COMPLETED",amount:{currency_code:"USD",value:"470.00"},final_capture:true}]};
  return o;
}
test("the artwork price plus explicit shipping and tax is exactly the frozen order total",()=>{
  assert.equal(totalCents(42000,3500,1500),47000);
  assert.equal(totalCents(42000,0,0),42000);
  assert.equal(totalCents(42000,-1,0),null);
  assert.equal(totalCents(0,3500,1500),null);
  assert.equal(totalCents(100000000,1,0),null);
  assert.equal(totalCents(100.1,0,0),null);
});
test("money parser never silently rounds or invents zero charges",()=>{
  for(const v of ["0","0.00"])assert.equal(centsFromText(v),0);
  assert.equal(centsFromText("42.01"),4201);
  for(const v of ["",null,1,"NaN","1e4","1.999","-1","1,000","1000000.01"])assert.equal(centsFromText(v),null);
});
test("bank transfer requires approved professional profile and configured account",()=>{
  assert.equal(paymentMethodAllowed("trade","bank_transfer",true,false),true);
  assert.equal(paymentMethodAllowed("retail","bank_transfer",true,true),false);
  assert.equal(paymentMethodAllowed("trade","bank_transfer",false,true),false);
  assert.equal(paymentMethodAllowed("admin","bank_transfer",true,true),false);
  assert.equal(paymentMethodAllowed("retail","paypal",false,true),true);
  assert.equal(paymentMethodAllowed("trade","paypal",true,false),false);
});
test("bank details must be explicit and structured; missing or malformed values fail closed",()=>{
  assert.deepEqual(parseBank(bank),bank);
  for(const bad of [null,{}, {...bank,account:""},{...bank,beneficiary:""},{...bank,swift:"",routing:""},{...bank,swift:"bad"},{...bank,bank:"x\ny"},{...bank,extra:"x"}])assert.equal(parseBank(bad),null);
});
test("delivery request is private structured input, not an amount or arbitrary field",()=>{
  assert.deepEqual(parseDelivery(delivery),delivery);
  assert.equal(parseDelivery({...delivery,country:"USA"}),null);
  assert.equal(parseDelivery({...delivery,line1:""}),null);
  assert.equal(parseDelivery({...delivery,city:"x\ny"}),null);
  assert.equal(parseDelivery({...delivery,tax:0}),null);
});
test("client cannot supply price, currency, role, bank details, provider ID, or capture ID",()=>{
  const good={action:"choose",orderId:id,method:"bank_transfer"};
  assert.deepEqual(parseCheckoutInput(good),good);
  for(const extra of [{amount:1},{quote_cents:1},{currency:"EUR"},{profile:"trade"},{owner_id:other},{bank_details:bank},{paid:true}])assert.equal(parseCheckoutInput({...good,...extra}),null);
  assert.equal(parseCheckoutInput({action:"paypal_capture",orderId:id,providerId:provider}),null);
  assert.equal(parseCheckoutInput({action:"paypal_capture",orderId:id,captureId:capture}),null);
  assert.equal(parseCheckoutInput({action:"paid",orderId:id}),null);
  assert.deepEqual(parseCheckoutInput({action:"paypal_capture",orderId:id}),{action:"paypal_capture",orderId:id});
});
test("bank reference is unique, deterministic and compact without customer metadata",()=>{
  assert.equal(paymentReference(id),paymentReference(id));
  assert.notEqual(paymentReference(id),paymentReference(other));
  assert.match(paymentReference(id),/^POY-[0-9A-Z]{25}$/);
  assert.throws(()=>paymentReference("invalid"));
});
test("PayPal receives frozen order breakdown, not the advertised artwork price",()=>{
  const p=paypalCreatePayload(order),u=p.purchase_units[0];
  assert.equal(u.amount.value,"470.00");
  assert.equal(u.amount.breakdown.item_total.value,"420.00");
  assert.equal(u.amount.breakdown.shipping.value,"35.00");
  assert.equal(u.amount.breakdown.tax_total.value,"15.00");
  assert.equal(u.reference_id,id);assert.equal(u.custom_id,id);assert.equal(u.invoice_id,paymentReference(id));
  assert.equal(p.payment_source.paypal.experience_context.shipping_preference,"SET_PROVIDED_ADDRESS");
  assert.equal(u.shipping.address.country_code,"US");
});
test("only matching provider order and exact complete capture can be settled",()=>{
  assert.equal(inspectPayPalOrder(details(),order,merchant,provider).kind,"created");
  assert.equal(inspectPayPalOrder(details("APPROVED"),order,merchant,provider).kind,"approved");
  assert.deepEqual(inspectPayPalOrder(completed(),order,merchant,provider),{kind:"completed",providerId:provider,captureId:capture});
  const o=completed();o.purchase_units[0].payments.captures[0].status="PENDING";
  assert.equal(inspectPayPalOrder(o,order,merchant,provider).kind,"pending");
});
test("wrong merchant, order reference, amount/currency, shipping address or duplicate capture rejected",()=>{
  const mutations=[
    o=>{o.id="OTHERORDER";},o=>{o.intent="AUTHORIZE";},o=>{o.purchase_units[0].custom_id=other;},
    o=>{o.purchase_units[0].invoice_id=paymentReference(other);},o=>{o.purchase_units[0].reference_id=other;},
    o=>{o.purchase_units[0].payee.merchant_id="OTHER";},o=>{o.purchase_units[0].amount.value="420.00";},
    o=>{o.purchase_units[0].amount.currency_code="EUR";},o=>{o.purchase_units[0].shipping.address.country_code="FR";},
    o=>{o.purchase_units[0].shipping.address.address_line_1="OTHER STREET";},o=>{o.purchase_units[0].payments.captures[0].amount.value="469.99";},
    o=>{o.purchase_units[0].payments.captures[0].amount.currency_code="EUR";},
    o=>{o.purchase_units[0].payments.captures[0].final_capture=false;},o=>{o.purchase_units[0].payments.captures.push(o.purchase_units[0].payments.captures[0]);},
    o=>{o.purchase_units.push(o.purchase_units[0]);}
  ];
  for(const mutate of mutations){const o=completed();mutate(o);assert.equal(inspectPayPalOrder(o,order,merchant,provider).kind,"invalid");}
});
test("a completed order without capture evidence is not a settled payment",()=>{
  assert.equal(inspectPayPalOrder(details("COMPLETED"),order,merchant,provider).kind,"pending");
  const c=completed();c.status="APPROVED";assert.equal(inspectPayPalOrder(c,order,merchant,provider).kind,"pending");
});
