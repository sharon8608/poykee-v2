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

test("bank addresses are optional for legacy rows, supported for new instructions, and never shown in masked summaries", async()=>{
  const {parseBank}=await import("../src/lib/checkout/model.ts");
  const {parseBankAddressUpdate}=await import("../src/lib/checkout/bank-model.ts");
  const address="Fixture bank, 123 Synthetic Street, Test City, US";
  const updated={...details,bank_address:address,beneficiary_address:"Synthetic merchant address"};
  assert.deepEqual(parseBank(updated),updated);
  for(const invalid of ["", "   ", "A\nB", "x".repeat(301), 5])assert.equal(parseBank({...updated,bank_address:invalid}),null);
  const summary=bankSummary({...config,details:updated,updated_at:"2026-12-28T00:00:00Z"});
  assert.equal(summary.hasBankAddress,true);
  assert.equal(summary.hasBeneficiaryAddress,true);
  assert.equal(JSON.stringify(summary).includes(address),false);
  assert.equal(JSON.stringify(summary).includes(updated.beneficiary_address),false);
  const input={currency:"USD",revision:1,bankAddress:address,beneficiaryAddress:null};
  assert.deepEqual(parseBankAddressUpdate(input),input);
  for(const invalid of [{...input,revision:0},{...input,bankAddress:" "},{...input,account:"bad"},{...input,beneficiaryAddress:"\n"},{...input,beneficiaryAddress:5}])assert.equal(parseBankAddressUpdate(invalid),null);
});

test("only the approved trade order owner can reveal instructions while transfer is awaiting and unexpired",async()=>{
  const {canRevealBankInstructions}=await import("../src/lib/checkout/bank-model.ts");
  const actor={id:"fixture-owner",profile:"trade"};
  const order={owner_id:actor.id,profile:"trade",method:"bank_transfer",status:"awaiting_transfer",expires_at:"2030-01-01T00:00:00Z"};
  const now=Date.parse("2029-12-31");
  assert.equal(canRevealBankInstructions(actor,order,now),true);
  for(const a of [null,{...actor,id:"other"},{...actor,profile:"retail"},{...actor,profile:"admin"}])assert.equal(canRevealBankInstructions(a,order,now),false);
  for(const o of [{...order,profile:"retail"},{...order,method:"paypal"},{...order,method:null},{...order,expires_at:"bad"},...["awaiting_method","paid","paid_review","cancelled"].map(status=>({...order,status}))])assert.equal(canRevealBankInstructions(actor,o,now),false);
  assert.equal(canRevealBankInstructions(actor,order,Date.parse(order.expires_at)),false);
});
