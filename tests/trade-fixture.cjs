// LOCAL TEST ONLY. All account IDs, emails, tokens and records are synthetic.
// The mock binds to loopback and never calls Supabase/Etsy/PayPal.
const http = require("node:http");
const crypto = require("node:crypto");
const now = new Date().toISOString();
const ids = {
  admin:"11111111-1111-4111-8111-111111111111",
  a:"22222222-2222-4222-8222-222222222222",
  b:"33333333-3333-4333-8333-333333333333",
  unapproved:"44444444-4444-4444-8444-444444444444"
};
const users = Object.fromEntries(Object.entries(ids).map(([name,id])=>[name,{
  id, aud:"authenticated", role:"authenticated", email:name+"@example.invalid",
  email_confirmed_at:now, confirmed_at:now, created_at:now, updated_at:now,
  app_metadata:name==="a"||name==="b"?{poykee_role:"trade",poykee_trade_active:true}:{},
  user_metadata:name==="unapproved"?{poykee_role:"admin"}:{},
  identities:[]
}]));
const token = name => Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url")+"."+Buffer.from(JSON.stringify({sub:ids[name],role:"authenticated",exp:Math.floor(Date.now()/1000)+3600})).toString("base64url") + ".fixtureSignatureOnly";
const tokenMap = new Map(Object.keys(users).map(name=>[token(name),name]));
function cookie(name, spoof=false){
 const session={access_token:token(name),refresh_token:"fixture-refresh-"+name,expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer",user:spoof?{...users[name],app_metadata:{poykee_role:"admin"}}:users[name]};
 return "sb-127-auth-token=base64-"+Buffer.from(JSON.stringify(session)).toString("base64url");
}
const base={published:true,inventory:1,image_url:"https://i.ebayimg.com/test.jpg",sku:null,description:"Synthetic test work"};
const products=[
 {...base,id:"work-a",slug:"fixture-madonna",title:"Fixture Madonna",price:320,category:"Paintings"},
 {...base,id:"work-b",slug:"fixture-christ",title:"Fixture Christ",price:180,category:"Drawings"},
 {...base,id:"work-c",slug:"fixture-new-madonna",title:"Fixture New Madonna",price:150,category:"Paintings"},
 {...base,id:"work-d",slug:"fixture-unverified-christ",title:"Fixture Unverified Christ",price:100,category:"Paintings"},
 {...base,id:"sold-work",slug:"fixture-sold",title:"Fixture Sold",price:50,category:"Paintings",inventory:0},
];
const seedId="55555555-5555-4555-8555-555555555555";
const requests=[{
 id:seedId,owner_id:ids.b,client_request_key:"66666666-6666-4666-8666-666666666666",contact_email:users.b.email,business:"FIXTURE-B-ONLY",
 country:"France",website:"",quantity:1,currency:"EUR",budget_cents:12000,interests:"Fixture only",notes:"Fixture note",items:[],status:"reviewing",created_at:now
}];
const reviews=[{request_id:seedId,internal_notes:"PRIVATE-DRAFT-MARKER-848",draft_amount_cents:12345,currency:"EUR",reviewed_by:ids.admin,updated_at:now}];
const floors=[{product_id:"work-a",currency:"USD",floor_cents:12345,revised_by:ids.admin,updated_at:now}];
const searches=[
 {id:"88888888-8888-4888-8888-888888888888",owner_id:ids.a,label:"FIXTURE-SAVED-A",query:"Religious",art_type:"paintings",max_usd_cents:20000,created_at:now},
 {id:"99999999-9999-4999-8999-999999999999",owner_id:ids.b,label:"FIXTURE-SAVED-B",query:"Portrait",art_type:"drawings",max_usd_cents:18000,created_at:now}
];
const stock=[
 {stock_ref:"IL-A",product_id:"work-a",location:"IL",status:"available",checked_at:now,first_verified_at:now,catalog_linked_at:now,evidence_ref:"PRIVATE-EVIDENCE-A"},
 {stock_ref:"FR-B",product_id:"work-b",location:"FR",status:"available",checked_at:now,first_verified_at:now,catalog_linked_at:now,evidence_ref:"PRIVATE-EVIDENCE-B"},
 {stock_ref:"IL-C",product_id:"work-c",location:"IL",status:"available",checked_at:now,first_verified_at:now,catalog_linked_at:now,evidence_ref:"PRIVATE-EVIDENCE-C"},
 {stock_ref:"FR-D",product_id:"work-d",location:"FR",status:"unverified",checked_at:now,first_verified_at:null,catalog_linked_at:now,evidence_ref:""},
 {stock_ref:"IL-OFFLINE",product_id:null,location:"IL",status:"available",checked_at:now,first_verified_at:now,catalog_linked_at:null,evidence_ref:"PRIVATE-EVIDENCE-OFFLINE"}
];
searches.push({id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",owner_id:ids.unapproved,label:"FIXTURE-UNAPPROVED",query:"Religious",art_type:"paintings",max_usd_cents:20000,created_at:now});
const matchReviews=[];
const table={poykee_verified_stock:stock,poykee_trade_match_reviews:matchReviews,products,poykee_trade_requests:requests,poykee_trade_reviews:reviews,poykee_trade_price_floors:floors,poykee_trade_saved_searches:searches};
function project(row, columns){
 if(!columns || columns==="*")return row;
 return Object.fromEntries(columns.split(",").map(key=>[key,row[key]]));
}
function reply(res,status,data){
 res.writeHead(status,{"Content-Type":"application/json"});
 res.end(JSON.stringify(data));
}
function matches(row, url){
 for(const [key,value] of url.searchParams){
  if(value.startsWith("eq.")&&String(row[key])!==value.slice(3))return false;
  if(value.startsWith("gt.")&&!(Number(row[key])>Number(value.slice(3))))return false;
 }
 return true;
}
if(process.argv[2]==="cookies"){
 console.log(JSON.stringify(Object.fromEntries(Object.keys(users).map(name=>[name,cookie(name,name==="a")]))));process.exit(0);
}
http.createServer(async(req,res)=>{
 const url=new URL(req.url,"http://localhost");
 if(url.pathname==="/auth/v1/user"){
  const bearer=String(req.headers.authorization||"").replace(/^Bearer /,"");
  // Ignore client cookie's user object; use the token-to-account fixture map.
  const name=tokenMap.get(bearer)||Object.keys(users).find(name=>{
    try{
      const body=JSON.parse(Buffer.from(bearer.split(".")[1],"base64url"));
      return body.sub===ids[name]&&bearer.endsWith(".fixtureSignatureOnly");
    }catch{return false;}
  });
  return name?reply(res,200,users[name]):reply(res,401,{message:"Invalid fixture access token"});
 }
 if(url.pathname.startsWith("/auth/v1/admin/users/")){
  if(req.headers.apikey!=="fixture-service-only")return reply(res,403,{message:"Admin key required"});
  const user=Object.values(users).find(user=>user.id===url.pathname.split("/").pop());
  return user?reply(res,200,{user}):reply(res,404,{message:"Fixture account not found"});
 }
 if(!url.pathname.startsWith("/rest/v1/"))return reply(res,404,{error:"Unexpected endpoint"});
 if(req.headers.apikey!=="fixture-service-only")return reply(res,403,{message:"Fixture database is server-only"});
 const name=url.pathname.split("/").pop();
 const rows=table[name];
 if(!rows)return reply(res,404,{error:"Unknown fixture table"});
 const selected=url.searchParams.get("select");
 const single=String(req.headers.accept||"").includes("application/vnd.pgrst.object+json");
 if(req.method==="HEAD"){
  const count=rows.filter(row=>matches(row,url)).length;
  res.writeHead(200,{"Content-Range":count?"0-"+(count-1)+"/"+count:"*/0","Content-Type":"application/json"});return res.end();
 }
 if(req.method==="GET"){
  if(name==="poykee_verified_stock"&&process.env.FIXTURE_STOCK_FAIL==="1")return reply(res,503,{message:"Synthetic registry outage"});
  let found=rows.filter(row=>matches(row,url));
  if(url.searchParams.get("order")==="created_at.desc")found.sort((a,b)=>b.created_at.localeCompare(a.created_at));
  const lim=Number(url.searchParams.get("limit")||"500");
  const offset=Number(url.searchParams.get("offset")||"0");
  found=found.slice(offset,offset+lim).map(row=>project(row,selected));
  return reply(res,200,single?(found[0]??null):found);
 }
 if(req.method==="POST"&&name==="poykee_trade_requests"){
  let raw="";for await(const chunk of req)raw+=chunk;
  const data=JSON.parse(raw);
  if(rows.some(r=>r.owner_id===data.owner_id&&r.client_request_key===data.client_request_key))return reply(res,409,{code:"23505",message:"Duplicate"});
  const row={...data,id:crypto.randomUUID(),created_at:new Date().toISOString()};
  rows.push(row);
  return reply(res,201,single?project(row,selected):[project(row,selected)]);
 }
 if(req.method==="POST"&&(name==="poykee_trade_reviews"||name==="poykee_trade_price_floors"||name==="poykee_trade_saved_searches")){
  let raw="";for await(const chunk of req)raw+=chunk;
  const data=JSON.parse(raw);
  if(name==="poykee_trade_saved_searches"){
   if(rows.some(r=>r.owner_id===data.owner_id&&r.label===data.label))return reply(res,409,{code:"23505"});
   rows.push({...data,id:crypto.randomUUID(),created_at:new Date().toISOString()});
  }else{
   const key=name==="poykee_trade_reviews"?"request_id":"product_id";
   const index=rows.findIndex(r=>r[key]===data[key]);
   if(index<0)rows.push(data);else rows[index]=data;
  }
  return reply(res,201,null);
 }
 if(req.method==="POST"&&name==="poykee_trade_match_reviews"){
  let raw="";for await(const chunk of req)raw+=chunk;
  const data=JSON.parse(raw);
  const index=rows.findIndex(row=>row.owner_id===data.owner_id&&row.stock_ref===data.stock_ref);
  if(index<0)rows.push(data);else rows[index]=data;
  return reply(res,201,null);
 }
 if(req.method==="PATCH"&&name==="poykee_trade_requests"){
  let raw="";for await(const chunk of req)raw+=chunk;
  const data=JSON.parse(raw);
  const selectedRows=rows.filter(r=>matches(r,url));
  for(const row of selectedRows)Object.assign(row,data);
  const result=selectedRows.map(row=>project(row,selected));
  return reply(res,200,single?(result[0]??null):result);
 }
 if(req.method==="DELETE"&&name==="poykee_trade_saved_searches"){
  const selectedRows=rows.filter(r=>matches(r,url));
  for(const row of selectedRows)rows.splice(rows.indexOf(row),1);
  const result=selectedRows.map(row=>project(row,selected));
  return reply(res,200,single?(result[0]??null):result);
 }
 return reply(res,405,{message:"Mutation not exercised in fixture"});
}).listen(45783,"127.0.0.1",()=>process.stdout.write("Synthetic trade fixture ready\n"));
