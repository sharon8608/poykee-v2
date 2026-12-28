import "server-only";
import {createClient} from "@supabase/supabase-js";
import {randomUUID,timingSafeEqual} from "node:crypto";
import {requireTrade,requireAdmin,tradeWritesEnabled,tradePortalEnabled} from "@/lib/auth/server";
import {actorFromVerifiedUser} from "@/lib/auth/roles";
import {isPreview,previewLocked} from "@/lib/preview-safety";
import {getConciergeProducts,verifiedStockEnabled} from "@/lib/concierge/stock-store";
import {validRequestId} from "@/lib/concierge/request-model";
import type {SavedSearch} from "@/lib/concierge/saved-search";
import {planDigest,digestMessage,weekKey,type SeenState} from "./digest";

const PROFILES="poykee_alert_profiles",DELIVERIES="poykee_alert_deliveries";
type Profile={owner_id:string;email:string;enabled:boolean;locale:"fr"|"en";unsubscribe_token:string;seen:SeenState;updated_at:string};
const FIELDS="owner_id,email,enabled,locale,unsubscribe_token,seen,updated_at";
function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key)throw new Error("Alert service unavailable");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
}
export function alertReadiness(){
 return {enabled:process.env.POYKEE_ALERT_EMAILS_ENABLED==="true",sender:Boolean(process.env.RESEND_API_KEY&&process.env.POYKEE_ALERT_FROM&&/@poykee\.com(?:>|$)/i.test(process.env.POYKEE_ALERT_FROM)),secret:Boolean(process.env.CRON_SECRET&&process.env.CRON_SECRET.length>=32),stock:verifiedStockEnabled(),trade:tradePortalEnabled(),production:!isPreview()&&process.env.VERCEL_ENV==="production"};
}
export function cronAuthorized(header:string|null){
 const secret=process.env.CRON_SECRET;
 if(!secret||secret.length<32||!header)return false;
 const expected=Buffer.from("Bearer "+secret),actual=Buffer.from(header);
 return expected.length===actual.length&&timingSafeEqual(expected,actual);
}
export async function getMyAlertPreference(){
 const actor=await requireTrade();
 try{const r=await db().from(PROFILES).select("enabled,email").eq("owner_id",actor.id).maybeSingle();return r.error?null:Boolean(r.data?.enabled&&r.data.email===actor.email);}catch{return null;}
}
export async function setMyAlertPreference(enable:boolean,locale:"fr"|"en"){
 const actor=await requireTrade();
 if(previewLocked()||!tradeWritesEnabled())return false;
 try{
  const client=db();
  if(!enable){const r=await client.from(PROFILES).update({enabled:false,updated_at:new Date().toISOString()}).eq("owner_id",actor.id);return !r.error;}
  const old=await client.from(PROFILES).select("enabled,email").eq("owner_id",actor.id).maybeSingle();
  if(old.error)return false;
  if(old.data?.enabled&&old.data.email===actor.email)return true;
  const r=await client.from(PROFILES).upsert({owner_id:actor.id,email:actor.email,enabled:true,locale,consent_at:new Date().toISOString(),unsubscribe_token:randomUUID(),seen:{},last_checked_at:null,updated_at:new Date().toISOString()},{onConflict:"owner_id"});
  return !r.error;
 }catch{return false;}
}
export async function unsubscribeAlerts(token:string){
 if(isPreview()||!validRequestId(token))return false;
 try{const r=await db().from(PROFILES).update({enabled:false,updated_at:new Date().toISOString()}).eq("unsubscribe_token",token);return !r.error;}catch{return false;}
}
export async function adminAlertOverview(){
 await requireAdmin();
 const r=alertReadiness();
 try{const client=db();const [profiles,deliveries]=await Promise.all([client.from(PROFILES).select("owner_id",{count:"exact",head:true}).eq("enabled",true),client.from(DELIVERIES).select("status,created_at").order("created_at",{ascending:false}).limit(50)]);return {r,subscribers:profiles.error?null:profiles.count,deliveries:deliveries.error?null:deliveries.data};}catch{return {r,subscribers:null,deliveries:null};}
}
async function sendDigest(email:string,message:ReturnType<typeof digestMessage>,key:string){
 const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify({from:process.env.POYKEE_ALERT_FROM,to:[email],subject:message.subject,text:message.text,headers:{"List-Unsubscribe":"<"+message.unsubscribe+">","List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}}),signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error("Email provider rejected or uncertain");
 const data=await response.json() as {id?:unknown};if(typeof data.id!=="string"||!data.id)throw new Error("Missing provider confirmation");return data.id;
}
export async function runArtworkAlerts(){
 const readiness=alertReadiness();
 if(!Object.values(readiness).every(Boolean))return {status:"disabled",sent:0};
 const client=db(),products=await getConciergeProducts(); // Verified gate above; never fallback to unverified catalog.
 const results=await client.from(PROFILES).select(FIELDS).eq("enabled",true).order("last_checked_at",{ascending:true,nullsFirst:true}).order("owner_id").limit(25);
 if(results.error)throw new Error("Alert profiles unavailable");
 const week=weekKey(new Date());let sent=0,failed=0,checked=0;
 for(const p of (results.data||[]) as Profile[]){
  const now=new Date().toISOString();
  // Compare current consent version on every write; a concurrent opt-out cannot be undone.
  const touch=async (seen:SeenState)=>client.from(PROFILES).update({seen,last_checked_at:now}).eq("owner_id",p.owner_id).eq("updated_at",p.updated_at).eq("enabled",true);
  const auth=await client.auth.admin.getUserById(p.owner_id);
  const actor=auth.error?null:actorFromVerifiedUser(auth.data.user,{adminIds:process.env.POYKEE_ADMIN_USER_IDS,adminEmail:process.env.POYKEE_ADMIN_EMAIL});
  if(!actor||actor.role!=="trade"||actor.email!==p.email){await touch(p.seen);continue;}
  const s=await client.from("poykee_trade_saved_searches").select("id,label,query,art_type,max_usd_cents,created_at").eq("owner_id",p.owner_id).limit(50);
  if(s.error){failed++;await touch(p.seen);continue;}
  const plan=planDigest(products,s.data as SavedSearch[],p.seen||{});checked++;
  if(!plan.works.length||sent>=5){await touch(plan.baseline);continue;}
  const claim=await client.from(DELIVERIES).insert({owner_id:p.owner_id,week_key:week,work_ids:plan.works.map(x=>x.id),status:"claimed"});
  if(claim.error){await touch(plan.baseline);if(claim.error.code!=="23505")failed++;continue;}
  const update=async(status:string,providerId?:string)=>client.from(DELIVERIES).update({status,...(providerId?{provider_id:providerId}:{})}).eq("owner_id",p.owner_id).eq("week_key",week);
  const fresh=await client.from(PROFILES).select("enabled,updated_at,email").eq("owner_id",p.owner_id).maybeSingle();
  if(fresh.error||!fresh.data?.enabled||fresh.data.updated_at!==p.updated_at||fresh.data.email!==p.email){await update("cancelled");continue;}
  // Persist the claim before the provider call. A crash or ambiguous provider response is
  // never retried automatically, even after Resend's idempotency window expires.
  try{
   const providerId=await sendDigest(p.email,digestMessage(plan.works,p.locale,p.unsubscribe_token),"poykee-alert/"+p.owner_id+"/"+week);
   sent++;await update("sent",providerId);await touch(plan.afterSend);
  }catch{failed++;await update("failed_or_uncertain");await touch(plan.afterSend);}
 }
 return {status:"complete",sent,failed,checked};
}
