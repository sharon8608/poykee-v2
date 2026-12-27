import test from "node:test";
import assert from "node:assert/strict";
import {parseCheckoutInput,paymentMethodAllowed} from "../src/lib/checkout/model.ts";
import {catalogueTotalCents} from "../src/lib/checkout/catalogue-model.ts";
import {parseBankSettings,bankSummary,maskAccount} from "../src/lib/checkout/bank-model.ts";
const details={beneficiary:"Fixture merchant",bank:"Fixture bank",account:"TEST00123456",swift:"TESTUS00",routing:""};
const config={currency:"USD",country:"US",revision:0,details,enabled:true};
test("catalogue requests accept only exact IDs and expected current cents; no payment or bank fields",()=>{
  const request={action:"catalogue_purchase",ids:["b","a"],expectedCents:42000};
  assert.deepEqual(parseCheckoutInput(request),{...request,ids:["a","b"]});
  for(const invalid of [{...request,ids:["a","a"]},{...request,ids:[]},{...request,ids:["x y"]},{...request,expectedCents:0},{...request,expectedCents:1.2},{...request,expectedCents:"42000"},{...request,bank:details},{...request,currency:"EUR"},{...request,price:1}])
    assert.equal(parseCheckoutInput(invalid),null);
});
test("catalogue comparison totals reject missing, negative, nonfinite and oversized amounts",()=>{
  assert.equal(catalogueTotalCents([245.15,320.80]),56595);
  assert.equal(catalogueTotalCents([.01]),1);
  for(const prices of [[],[0],[-1],[NaN],[Infinity],[1000000,1],[..."1234567890123"].map(Number)])assert.equal(catalogueTotalCents(prices),null);
});
test("bank settings are explicit per-currency, revisioned and strictly shaped",()=>{
  assert.deepEqual(parseBankSettings(config),config);
  for(const value of [{...config,currency:"GBP"},{...config,country:"usa"},{...config,revision:-1},{...config,revision:1.5},{...config,enabled:"true"},{...config,details:{...details,account:"----"}},{...config,details:{...details,swift:"",routing:""}},{...config,details:{...details,secret:"not allowed"}},{...config,owner:"spoof"}])
    assert.equal(parseBankSettings(value),null);
});
test("existing bank account is masked; retail cannot select a bank even when configured",()=>{
  const summary=bankSummary({...config,updated_at:"2026-12-27T00:00:00Z"});
  assert.equal(summary.maskedAccount,"•••• 3456");
  assert.equal(maskAccount("TEST 0012 3456"),"•••• 3456");
  assert.equal(JSON.stringify(summary).includes(details.account),false);
  assert.equal(JSON.stringify(summary).includes(details.swift),false);
  assert.equal(paymentMethodAllowed("retail","bank_transfer",true,true),false);
  assert.equal(paymentMethodAllowed("trade","bank_transfer",false,true),false);
  assert.equal(paymentMethodAllowed("trade","bank_transfer",true,false),true);
});

test("Payoneer instructions preserve exact transfer network without guessing",()=>{
 const ach={...config,details:{...details,swift:"",routing:"000000000",network:"ACH",account_type:"Checking"}};
 assert.deepEqual(parseBankSettings(ach),ach);
 assert.equal(parseBankSettings({...ach,details:{...ach.details,routing:"123"}}),null);
 const sepa={...config,currency:"EUR",country:"DE",details:{...details,account:"DE00123456789012345678",swift:"",routing:"",network:"SEPA"}};
 assert.deepEqual(parseBankSettings(sepa),sepa);
 assert.equal(parseBankSettings({...sepa,details:{...sepa.details,account:"INVALID"}}),null);
});
