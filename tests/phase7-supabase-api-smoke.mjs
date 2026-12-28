// Real local GoTrue & PostgREST, disposable synthetic records only.
// No calls to a cloud database, payment provider, or marketplace.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
const url = process.env.API_URL;
const anon = process.env.ANON_KEY;
const service = process.env.SERVICE_ROLE_KEY;
assert.equal(url,"http://127.0.0.1:54321");
assert.ok(anon && service && anon !== service);
const password = randomUUID() + "aA1!";
async function api(path,{key=service,token=key,method="GET",body}={}){
  const r=await fetch(url+path,{
    method,headers:{apikey:key,authorization:"Bearer "+token,"content-type":"application/json"},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),
    redirect:"error",signal:AbortSignal.timeout(15000)
  });
  const data=await r.json().catch(()=>null);
  return {status:r.status,data};
}
function good(r,label){assert.ok(r.status>=200&&r.status<300,label+" HTTP "+r.status+" "+(r.data?.code??""));return r.data;}
function denied(r,label){assert.ok([401,403,404].includes(r.status),label+" expected denial, got "+r.status);}
async function user(role,metadata){
  const email=role+"-"+randomUUID()+"@example.com";
  const created=good(await api("/auth/v1/admin/users",{method:"POST",body:{email,password,email_confirm:true,app_metadata:metadata}}),"create synthetic "+role);
  const u=created.user??created;
  assert.ok(u.id);
  const session=good(await api("/auth/v1/token?grant_type=password",{key:anon,method:"POST",body:{email,password}}),"sign in synthetic "+role);
  assert.ok(session.access_token);
  const actual=good(await api("/auth/v1/user",{key:anon,token:session.access_token}),"verified auth identity");
  assert.equal(actual.id,u.id);
  for(const [k,v] of Object.entries(metadata))assert.equal(actual.app_metadata[k],v);
  return {id:u.id,token:session.access_token};
}
const rpc=(name,body,credentials={})=>api("/rest/v1/rpc/"+name,{method:"POST",body,...credentials});
const code=async(name,body,wanted="ok")=>{
  const data=good(await rpc(name,body),name);
  assert.equal(data.code,wanted,name);return data;
};
// Allow PostgREST schema reload to complete; require actual service-only access.
let ready=false;
for(let i=0;i<20;i++){
  const response=await api("/rest/v1/products?select=id");
  if(response.status===200&&response.data?.length===2){ready=true;break;}
  await new Promise(r=>setTimeout(r,500));
}
assert.ok(ready,"local REST schema not ready");
const admin=await user("admin",{});
const pro=await user("trade",{poykee_role:"trade",poykee_trade_active:true});
const retail=await user("retail",{poykee_role:"buyer",poykee_buyer_active:true});
const direct={p_owner:pro.id,p_ids:["api-fixture-a"],p_expected_cents:30000};
denied(await api("/rest/v1/poykee_bank_accounts?select=*",{key:anon}),"anonymous bank reads");
denied(await api("/rest/v1/poykee_bank_accounts?select=*",{key:anon,token:pro.token}),"trade direct bank reads");
denied(await rpc("poykee_request_catalogue_purchase",direct,{key:anon,token:retail.token}),"client RPC owner spoof");
await code("poykee_request_catalogue_purchase",{...direct,p_expected_cents:29999},"amount_mismatch");
const bank={beneficiary:"Synthetic merchant",bank:"Fixture bank",account:"TEST00123456",swift:"TESTUS00",routing:"",bank_address:"Synthetic bank address"};
await code("poykee_save_bank_account",{p_admin:admin.id,p_currency:"USD",p_country:"US",p_revision:0,p_details:bank,p_enabled:true});
const session=await code("poykee_request_catalogue_purchase",direct);
const duplicate=await code("poykee_request_catalogue_purchase",direct,"existing");
assert.equal(duplicate.id,session.id);
const delivery={name:"Synthetic buyer",line1:"1 Test Street",line2:"",city:"New York",region:"NY",postal:"10001",country:"US"};
const makeOrder=async(owner,sessionId,shipping=0,tax=0)=>{
  await code("poykee_save_order_delivery",{p_owner:owner,p_session:sessionId,p_delivery:delivery});
  return code("poykee_issue_order",{p_admin:admin.id,p_session:sessionId,p_revision:1,p_delivery_revision:1,p_shipping:shipping,p_tax:tax});
};
const order=await makeOrder(pro.id,session.id,1500,500);
const choose=(owner,id,method,wanted="ok")=>code("poykee_order_step",{p_owner:owner,p_order:id,p_action:"choose",p_method:method,p_bank:null,p_provider_id:null},wanted);
await choose(pro.id,order.id,"bank_transfer");
const stored=good(await api("/rest/v1/poykee_orders?select=total_cents,bank_details,method&id=eq."+order.id),"stored order");
assert.equal(stored.length,1);
assert.equal(stored[0].total_cents,32000);
assert.equal(stored[0].method,"bank_transfer");
assert.deepEqual(stored[0].bank_details,bank);
denied(await api("/rest/v1/poykee_orders?select=bank_details",{key:anon,token:retail.token}),"retail direct order access");
const s2=await code("poykee_request_catalogue_purchase",{p_owner:retail.id,p_ids:["api-fixture-b"],p_expected_cents:10000});
const o2=await makeOrder(retail.id,s2.id);
await choose(retail.id,o2.id,"bank_transfer","forbidden");
await choose(retail.id,o2.id,"paypal"); // selection only, never contacts PayPal
console.log("Synthetic local Supabase Auth + REST assertions passed (no payment providers contacted).");
