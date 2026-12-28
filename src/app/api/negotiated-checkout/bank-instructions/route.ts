import {buyerBankInstructions} from "@/lib/checkout/store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:object,status:number)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store, max-age=0","X-Robots-Tag":"noindex, nofollow","Vary":"Cookie","Referrer-Policy":"no-referrer"}});
export async function POST(request:Request){
  if(request.headers.get("origin")!==(process.env.POYKEE_TRADE_ORIGIN||new URL(request.url).origin))return reply({error:"Unavailable"},403);
  if(!request.headers.get("content-type")?.toLowerCase().includes("application/json"))return reply({error:"Unavailable"},415);
  if(Number(request.headers.get("content-length"))>1024)return reply({error:"Unavailable"},413);
  let body:unknown;
  try{const raw=await request.text();if(raw.length>1024)return reply({error:"Unavailable"},413);body=JSON.parse(raw);}catch{return reply({error:"Unavailable"},400);}
  if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==1||!Object.hasOwn(body,"orderId"))return reply({error:"Unavailable"},400);
  const instructions=await buyerBankInstructions((body as {orderId:unknown}).orderId);
  return instructions?reply({instructions},200):reply({error:"Unavailable"},404);
}
