// Test only. Uses the fresh local Supabase instance created by the shell runner.
// Real Next.js browser UI; no live credentials, real payments or outbound browser requests.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {spawn,spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const api=process.env.API_URL,anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
const origin="http://127.0.0.1:45784";
assert.equal(api,"http://127.0.0.1:54321");
assert.ok(anon&&service&&anon!==service);
assert.ok(process.env.POYKEE_PLAYWRIGHT_DIR,"missing isolated Playwright directory");
const {chromium}=createRequire(path.resolve(process.env.POYKEE_PLAYWRIGHT_DIR,"package.json"))("playwright");
const password=randomUUID()+"!aA1";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function rest(endpoint,{body,method=body?"POST":"GET"}={}){
  const r=await fetch(api+endpoint,{method,headers:{apikey:service,authorization:"Bearer "+service,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(15000)});
  const data=await r.json().catch(()=>null);
  assert.ok(r.ok,endpoint+" HTTP "+r.status+" "+(data?.code??""));
  return data;
}
const rpc=(name,body)=>rest("/rest/v1/rpc/"+name,{body});
async function createUser(name,app_metadata){
  const email=name+"-"+randomUUID()+"@example.com";
  const result=await rest("/auth/v1/admin/users",{body:{email,password,email_confirm:true,app_metadata}});
  const user=result.user??result;
  assert.ok(user.id);
  return {id:user.id,email,password};
}
const admin=await createUser("ui-admin",{});
const buyer=await createUser("ui-trade",{poykee_role:"trade",poykee_trade_active:true});
const retail=await createUser("ui-retail",{poykee_role:"buyer",poykee_buyer_active:true});
const ordinary=await createUser("ui-customer",{});
const configured={
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL:api,NEXT_PUBLIC_SUPABASE_ANON_KEY:anon,SUPABASE_SECRET_KEY:service,
  POYKEE_ADMIN_USER_IDS:admin.id,POYKEE_ADMIN_EMAIL:"",POYKEE_CUSTOMER_ACCOUNTS_ENABLED:"true",
  POYKEE_TRADE_ORIGIN:origin,POYKEE_TRADE_PORTAL_ENABLED:"true",POYKEE_TRADE_WRITES_ENABLED:"true",
  POYKEE_VERIFIED_STOCK_ENABLED:"true",POYKEE_VERIFIED_STOCK_MAX_AGE_DAYS:"1",
  POYKEE_NEGOTIATION_ENABLED:"true",POYKEE_NEGOTIATION_WRITES_ENABLED:"true",
  POYKEE_NEGOTIATION_AUTO_COUNTERS:"false",POYKEE_NEGOTIATION_AUTO_QUOTES:"false",
  POYKEE_LEGACY_CHECKOUT_PAUSED:"true",POYKEE_NEGOTIATED_CHECKOUT_ENABLED:"true",
  POYKEE_CATALOGUE_CHECKOUT_ENABLED:"true",POYKEE_BANK_SETTINGS_ENABLED:"true",
  POYKEE_NEGOTIATED_PAYPAL_MODE:"",POYKEE_NEGOTIATED_PAYPAL_CLIENT_ID:"",
  POYKEE_NEGOTIATED_PAYPAL_CLIENT_SECRET:"",POYKEE_NEGOTIATED_PAYPAL_MERCHANT_ID:"",
  POYKEE_NEGOTIATED_PAYPAL_LIVE_APPROVED:"false",POYKEE_PAYPAL_WEBHOOK_ENABLED:"false",POYKEE_PAYPAL_WEBHOOK_ID:"",PAYPAL_CLIENT_ID:"",PAYPAL_CLIENT_SECRET:"",
  VERCEL:"",VERCEL_ENV:"",VERCEL_GIT_COMMIT_REF:"",POYKEE_PREVIEW_STAGING_APPROVED:"false",
  NEXT_TELEMETRY_DISABLED:"1"
};
console.log("Building Next.js against the loopback-only test database.");
const build=spawnSync("npm",["run","build"],{cwd:root,env:configured,stdio:"inherit",timeout:300000});
assert.equal(build.status,0,"Local test build failed");
const server=spawn(process.execPath,[path.join(root,"node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","45784"],{cwd:root,env:configured,stdio:"inherit"});
let browser;
try{
  let ready=false;
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)throw Error("Local site stopped");
    try{const r=await fetch(origin+"/negotiation",{signal:AbortSignal.timeout(2000)});if(r.ok){ready=true;break;}}catch{}
    await sleep(500);
  }
  assert.ok(ready,"Local app unavailable");
  const disabledWebhook=await fetch(origin+"/api/paypal/webhook",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
  assert.equal(disabledWebhook.status,503,"unconfigured webhook must be disabled");
  browser=await chromium.launch({headless:true});
  async function newPage(viewport){
    const ctx=await browser.newContext({viewport,serviceWorkers:"block"});
    await ctx.route("**/*",route=>{
      const wanted=new URL(route.request().url()).origin;
      return [origin,api].includes(wanted)?route.continue():route.abort();
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(20000);
    return p;
  }
  const professional=await newPage({width:375,height:812});
  const owner=await newPage({width:1440,height:900});
  const privateBuyer=await newPage({width:768,height:1024});
  const go=(p,url)=>p.goto(origin+url,{waitUntil:"domcontentloaded"});
  const see=(p,text)=>p.getByText(text,{exact:false}).first().waitFor({state:"visible"});
  const button=(p,name)=>p.getByRole("button",{name,exact:true});
  const heading=(p,name)=>p.getByRole("heading",{name,exact:true}).waitFor({state:"visible"});
  const formByButton=(p,name)=>p.locator("form").filter({has:button(p,name)});
  const fill=(scope,name,value)=>scope.locator('input[name="'+name+'"]').fill(value);
  const check=(scope,name)=>scope.locator('input[type=checkbox][name="'+name+'"]').check();
  const post=(p,body)=>p.evaluate(async(data)=>{
    const r=await fetch("/api/negotiated-checkout",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});return {status:r.status,body:await r.json()};
  },body);
  async function login(p,route,user,visible){
    await go(p,route);
    await p.getByLabel("Email address").fill(user.email);
    await p.getByLabel("Password",{exact:true}).fill(user.password);
    await button(p,"Sign in").click();
    await see(p,visible);
  }
  async function checkViewport(p,width,height,label){
    await p.setViewportSize({width,height});
    await p.evaluate(()=>document.fonts.ready.then(()=>true));
    const sizes=await p.evaluate(()=>({viewport:innerWidth,content:document.documentElement.scrollWidth}));
    assert.ok(sizes.content<=sizes.viewport+1,label+" horizontal overflow "+JSON.stringify(sizes));
    console.log(label+" viewport "+width+"px fits");
  }
  async function delivery(p){
    await heading(p,"Delivery details");
    for(const [key,value] of Object.entries({name:"Synthetic buyer",line1:"1 Test Street",line2:"",city:"New York",region:"NY",postal:"10001",country:"US"}))await fill(p,key,value);
    await button(p,"Save delivery details").click();
    await see(p,"Address saved.");
  }
  const customer=await newPage({width:375,height:812});
  await go(customer,"/");
  await heading(customer,"The art of collecting.");
  const logo=customer.locator('header img[alt="Poykee"]');
  assert.equal(await logo.count(),1);
  await checkViewport(customer,320,812,"New home");
  await checkViewport(customer,375,812,"New home");
  await checkViewport(customer,768,1024,"New home");
  await checkViewport(customer,1440,900,"New home");
  await button(customer,"Français").click();
  await heading(customer,"L’art de collectionner.");
  assert.equal(await customer.locator("html").getAttribute("lang"),"fr");
  await go(customer,"/find?q=religious");
  await heading(customer,"Trouvez-moi une œuvre");
  await customer.getByRole("heading",{name:/œuvre[s]? correspondante[s]?/}).waitFor({state:"visible"});
  await go(customer,"/account");
  await heading(customer,"Mon compte");
  await button(customer,"English").click();
  await heading(customer,"My account");
  await customer.getByLabel("Email address").fill(ordinary.email);
  await customer.getByLabel("Password",{exact:true}).fill(ordinary.password);
  await button(customer,"Sign in").click();
  await see(customer,ordinary.email);
  await go(customer,"/trade/account");
  assert.ok(!customer.url().includes("/trade/account"));
  await go(customer,"/account");
  await button(customer,"Sign out").click();
  await heading(customer,"Sign in");
  await button(customer,"New account").click();
  await heading(customer,"Create an account");
  const newEmail="new-"+randomUUID()+"@example.com";
  await customer.getByLabel("Email address").fill(newEmail);
  await customer.getByLabel("Password",{exact:true}).fill(password);
  await button(customer,"Create an account").click();
  // The disposable CLI may auto-confirm email. Production requires confirmation
  // (verified separately in the hosted project's Auth settings).
  try {
    await customer.getByText("Check your email for a confirmation link",{exact:false}).or(customer.getByText(newEmail,{exact:true})).first().waitFor({state:"visible"});
  } catch (error) {
    console.error("Synthetic signup outcome:",await customer.locator("main").innerText());
    throw error;
  }
  const invalidCallback=await fetch(origin+"/account/callback?code=invalid",{redirect:"manual"});
  assert.equal(invalidCallback.status,307);
  assert.match(invalidCallback.headers.get("location")||"",/\/account\?error=link$/);
  console.log("Bilingual responsive shop, ordinary customer sign-in, privilege isolation, sign-out and signup initiation verified.");
  await login(owner,"/poykee-admin/login",admin,"Poykee Admin");
  await go(owner,"/poykee-admin/trade/bank");
  await heading(owner,"Comptes de réception · Payoneer / banque");
  const usd=owner.locator("section").filter({has:owner.getByRole("heading",{name:"USD · compte de réception",exact:true})});
  const bankForm=usd.locator("form").filter({has:button(owner,"Enregistrer les coordonnées")});
  for(const [key,value] of Object.entries({country:"US",beneficiary:"Synthetic UI merchant",bank:"Synthetic UI bank",account:"TESTUI654321",swift:"TESTUS00",routing:"",bank_address:"Synthetic UI bank address"}))await fill(bankForm,key,value);
  await bankForm.locator('select[name="network"]').selectOption("SWIFT");
  await check(bankForm,"enabled");await check(bankForm,"confirm");
  await button(usd,"Enregistrer les coordonnées").click();
  await see(owner,"Coordonnées enregistrées.");
  assert.equal(await owner.getByText("TESTUI654321",{exact:true}).count(),0,"admin summary exposed the full account");
  await checkViewport(owner,768,1024,"Bank settings");
  await go(owner,"/poykee-admin/trade/pricing?id=ui-fixture-c");
  const floor=formByButton(owner,"Save private minimum only");
  await fill(floor,"amount","210");
  await button(owner,"Save private minimum only").click();
  await see(owner,"Private minimum saved.");
  console.log("Admin configured a synthetic bank and private minimum.");

  await login(professional,"/negotiation?item=ui-fixture-c",buyer,"Trade account");
  await heading(professional,"Make an offer");
  await checkViewport(professional,375,812,"Offer form");
  await professional.getByLabel("Total for this artwork").fill("180");
  await professional.getByLabel("This amount excludes shipping, duties and taxes.").check();
  await button(professional,"Submit offer").click();
  await professional.waitForURL(/\/negotiation\/[a-f0-9-]+$/);
  const session=new URL(professional.url()).pathname.split("/").at(-1);
  await see(professional,"Awaiting personal review");
  assert.equal(await professional.getByText("210.00",{exact:false}).count(),0,"private minimum leaked");
  const adminPath="/poykee-admin/trade/negotiations/"+session;
  await go(owner,adminPath);
  const quote=formByButton(owner,"Approve personal quote");
  async function approve(amount){
    await fill(quote,"amount",amount);await check(quote,"separate");await check(quote,"confirm");
    await button(owner,"Approve personal quote").click();
  }
  await approve("200");await see(owner,"Quote blocked");
  await approve("230");await see(owner,"Decision recorded in this account.");
  await professional.reload({waitUntil:"domcontentloaded"});
  await see(professional,"$230.00");
  await button(professional,"Request to proceed").click();
  await delivery(professional);
  await go(owner,adminPath);
  const orderForm=formByButton(owner,"Issue fixed-price payment order");
  await fill(orderForm,"shipping","15");await fill(orderForm,"tax","5");await check(orderForm,"charges");await check(orderForm,"confirm");
  await button(owner,"Issue fixed-price payment order").click();
  await see(owner,"Order decision recorded.");
  const order=(await rest("/rest/v1/poykee_orders?select=id,artwork_cents,total_cents,status&session_id=eq."+session))[0];
  assert.equal(order.artwork_cents,23000);assert.equal(order.total_cents,25000);assert.equal(order.status,"awaiting_method");
  await professional.reload({waitUntil:"domcontentloaded"});
  await see(professional,"Total payable");
  await see(professional,"$250.00");
  await button(professional,"Bank transfer — trade accounts").click();
  await heading(professional,"Bank transfer instructions");
  assert.equal(await professional.getByText("TESTUI654321",{exact:true}).count(),0);
  await button(professional,"Show secure bank details").click();
  await see(professional,"TESTUI654321");
  await see(professional,"Synthetic UI bank address");
  for(const [w,h] of [[375,812],[768,1024],[1440,900]])await checkViewport(professional,w,h,"Bank checkout");
  console.log("Negotiated artwork subtotal and full payment amount stored correctly.");

  await login(privateBuyer,"/negotiation?item=ui-fixture-d&buy=1",retail,"Private buyer");
  await heading(privateBuyer,"Purchase at listed price");
  await button(privateBuyer,"Request purchase").click();
  await privateBuyer.waitForURL(/\/negotiation\/[a-f0-9-]+$/);
  const retailSession=new URL(privateBuyer.url()).pathname.split("/").at(-1);
  await delivery(privateBuyer);
  const blocked=await post(privateBuyer,{action:"choose",orderId:order.id,method:"bank_transfer"});
  assert.equal(blocked.status,404,"retail attempted to reach another account's order");
  const r=await go(privateBuyer,"/negotiation/"+session);
  assert.ok([200,404].includes(r.status()),"unexpected negotiation response");
  await see(privateBuyer,"This page could not be found");
  assert.equal(await privateBuyer.getByText("TESTUI654321",{exact:true}).count(),0);
  // The application correctly refuses to issue retail orders without a configured
  // provider. Seed one in this disposable DB only to prove the UI/API denies a
  // retail payment by bank even with a valid order belonging to that account.
  const retailOrder=await rpc("poykee_issue_order",{p_admin:admin.id,p_session:retailSession,p_revision:1,p_delivery_revision:1,p_shipping:0,p_tax:0});
  assert.equal(retailOrder.code,"ok");
  await go(privateBuyer,"/negotiation/"+retailSession);
  await see(privateBuyer,"No payment method is configured.");
  assert.equal(await button(privateBuyer,"Bank transfer — trade accounts").count(),0);
  assert.equal((await post(privateBuyer,{action:"choose",orderId:retailOrder.id,method:"bank_transfer"})).status,403);
  await checkViewport(privateBuyer,768,1024,"Retail checkout");
  const denied=await privateBuyer.evaluate(async (id)=>fetch("/api/negotiated-checkout/bank-instructions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId:id})}).then(r=>r.status),order.id);
  assert.equal(denied,404);
  console.log("Retail bank access and cross-account access denied.");

  await go(owner,adminPath);
  const confirm=formByButton(owner,"Record received payment");
  async function record(amount,ref){
    await fill(confirm,"received",amount);await fill(confirm,"reference",ref);await check(confirm,"confirmed");
    await button(owner,"Record received payment").click();
  }
  await record("249.99","SYNTHETIC-WRONG");
  await see(owner,"The received amount or currency does not exactly match");
  await record("250.00","SYNTHETIC-FULL");
  await see(owner,"Order decision recorded.");
  await professional.reload({waitUntil:"domcontentloaded"});
  await see(professional,"Payment received. We will contact you about delivery.");
  assert.equal(await professional.getByText("TESTUI654321",{exact:true}).count(),0);
  const paid=(await rest("/rest/v1/poykee_orders?select=status,total_cents,received_cents&session_id=eq."+session))[0];
  assert.deepEqual(paid,{status:"paid",total_cents:25000,received_cents:25000});
  const sold=(await rest("/rest/v1/products?select=inventory,published&id=eq.ui-fixture-c"))[0];
  assert.deepEqual(sold,{inventory:0,published:false});
  console.log("Full simulated professional bank payment, exact amount, and sold stock verified.");
}finally{
  if(browser)await browser.close();
  server.kill("SIGTERM");
}
