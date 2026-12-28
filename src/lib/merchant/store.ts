import "server-only";
import {createClient} from "@supabase/supabase-js";
import {requireAdmin} from "@/lib/auth/server";
import {getLiveProducts} from "@/lib/catalog";
import {getConciergeProducts,verifiedStockEnabled} from "@/lib/concierge/stock-store";
import {catalogueCheckoutEnabled} from "@/lib/checkout/flags";
import {isPreview} from "@/lib/preview-safety";
import {validRequestId} from "@/lib/concierge/request-model";
import {eligibleMerchantProduct,fingerprint,merchantItems,type Approval} from "./feed";
const TABLE="poykee_merchant_approvals";
function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key)throw new Error("Merchant database unavailable");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
}
export function merchantReadiness(){
 return {verified:verifiedStockEnabled(),checkout:catalogueCheckoutEnabled(),policies:process.env.POYKEE_MERCHANT_POLICIES_READY==="true",feed:!isPreview()&&process.env.POYKEE_MERCHANT_FEED_ENABLED==="true"};
}
async function approvals():Promise<Approval[]|null>{
 try{
  const rows:Approval[]=[];
  for(let offset=0;offset<50000;offset+=500){
   const r=await db().from(TABLE).select("product_id,fingerprint,condition,identifiers_absent").order("product_id",{ascending:true}).range(offset,offset+499);
   if(r.error||!Array.isArray(r.data))return null;rows.push(...r.data as Approval[]);if(r.data.length<500)return rows;
  }
  return null;
 }catch{return null;}
}
export async function merchantOverview(){
 await requireAdmin();
 const r=merchantReadiness(),catalog=await getLiveProducts().catch(()=>null);
 const verified=r.verified?await getConciergeProducts().catch(()=>null):[];
 const reviewed=await approvals();
 const ready=verified&&reviewed?merchantItems(verified,reviewed):[];
 return {r,catalog,verified,reviewed,ready,candidates:catalog?.filter(eligibleMerchantProduct)||[]};
}
export async function approveMerchant(input:{id:string;condition:string;noIdentifiers:boolean;imagesReviewed:boolean;dataReviewed:boolean}){
 const actor=await requireAdmin(),r=merchantReadiness();
 if(isPreview()||!r.verified||!r.checkout||!r.policies||!validRequestId(input.id)||!["used","new","refurbished"].includes(input.condition)||!input.noIdentifiers||!input.imagesReviewed||!input.dataReviewed)return false;
 const products=await getConciergeProducts().catch(()=>null),p=products?.find(p=>p.id===input.id);
 if(!p||!eligibleMerchantProduct(p))return false;
 try{const result=await db().from(TABLE).upsert({product_id:p.id,fingerprint:fingerprint(p),condition:input.condition,identifiers_absent:true,approved_by:actor.id,approved_at:new Date().toISOString()},{onConflict:"product_id"});return !result.error;}catch{return false;}
}
export async function publicMerchantData(){
 const r=merchantReadiness();
 if(!r.feed||!r.verified||!r.checkout||!r.policies)return null;
 try{const [verified,reviewed]=await Promise.all([getConciergeProducts(),approvals()]);return reviewed?{verified,reviewed}:null;}catch{return null;}
}
