import "server-only";
import {createClient} from "@supabase/supabase-js";
import {getActor,requireAdmin} from "@/lib/auth/server";
import {getAdminSupabase} from "@/lib/supabase";
import {negotiationEnabled,negotiationWritesEnabled,automaticCountersEnabled,automaticQuotesEnabled} from "./negotiation-flags";
import {validRequestId} from "./request-model";
import {type NegotiationSession,type NegotiationTurn,type DealPolicy,type NegotiationProfile,type OfferInput,type ProceedInput,validSchedule,amountValid} from "./negotiation-model";
const DEALS="poykee_negotiations",TURNS="poykee_negotiation_turns",POLICIES="poykee_negotiation_policies";
const SESSION_FIELDS="id,item_ids,profile,currency,status,revision,quote_cents,quote_expires_at,updated_at,purchase_kind";
const TURN_FIELDS="sequence,offer_cents,reply,counter_cents,created_at";
function db(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
  if(!url||!key)throw new Error("Negotiation unavailable");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
}
export async function negotiationActor(){
  const actor=await getActor();
  if(!negotiationEnabled()||!actor||(actor.role!=="trade"&&actor.role!=="buyer"))return null;
  return {...actor,profile:(actor.role==="trade"?"trade":"retail") as NegotiationProfile};
}
type RpcResult={code:string;id?:string};
function safeRpc(data:unknown):RpcResult{
  if(!data||typeof data!=="object")return {code:"unavailable"};
  const value=data as Record<string,unknown>;
  if(!["ok","existing","forbidden","invalid","conflict","not_found","increase_offer","rate_limit","private_check_failed"].includes(String(value.code)))return {code:"unavailable"};
  if(value.code==="ok"||value.code==="existing")return validRequestId(value.id)?{code:String(value.code),id:value.id}:{code:"unavailable"};
  return {code:String(value.code)};
}
export async function submitNegotiation(input:OfferInput|ProceedInput):Promise<RpcResult>{
  if(!negotiationWritesEnabled())return {code:"unavailable"};
  const actor=await negotiationActor();
  if(!actor)return {code:"forbidden"};
  try{
    const supabase=db();
    const response=input.action==="offer"
      ?await supabase.rpc("poykee_submit_negotiation",{p_owner:actor.id,p_key:input.key,p_session:input.sessionId,p_revision:input.revision,p_ids:input.ids,p_currency:input.currency,p_offer:input.offerCents,p_auto:automaticCountersEnabled(),p_auto_quote:automaticQuotesEnabled()})
      :await supabase.rpc("poykee_proceed_negotiation",{p_owner:actor.id,p_session:input.sessionId,p_revision:input.revision});
    return response.error?{code:"unavailable"}:safeRpc(response.data);
  }catch{return {code:"unavailable"};}
}
export async function myNegotiations():Promise<NegotiationSession[]|null>{
  const actor=await negotiationActor();if(!actor)return null;
  try{
    const result=await db().from(DEALS).select(SESSION_FIELDS).eq("owner_id",actor.id).eq("profile",actor.profile).order("updated_at",{ascending:false}).limit(50);
    return result.error?null:result.data as unknown as NegotiationSession[];
  }catch{return null;}
}
export async function myNegotiation(id:string){
  const actor=await negotiationActor();if(!actor||!validRequestId(id))return null;
  try{
    const client=db();
    const session=await client.from(DEALS).select(SESSION_FIELDS).eq("owner_id",actor.id).eq("profile",actor.profile).eq("id",id).maybeSingle();
    if(session.error||!session.data)return null;
    const turns=await client.from(TURNS).select(TURN_FIELDS).eq("owner_id",actor.id).eq("session_id",id).order("sequence",{ascending:true});
    if(turns.error)return null;
    return {session:session.data as unknown as NegotiationSession,turns:turns.data as unknown as NegotiationTurn[]};
  }catch{return null;}
}
export type AdminSession=NegotiationSession&{owner_id:string};
export async function adminNegotiations(){
  await requireAdmin();if(!negotiationEnabled())return null;
  try{
    const client=await getAdminSupabase();
    const response=await client.from(DEALS).select(SESSION_FIELDS+",owner_id").order("updated_at",{ascending:false}).limit(100);
    return response.error?null:response.data as unknown as AdminSession[];
  }catch{return null;}
}
export async function adminNegotiation(id:string){
  await requireAdmin();if(!negotiationEnabled()||!validRequestId(id))return null;
  try{
    const client=await getAdminSupabase();
    const result=await client.from(DEALS).select(SESSION_FIELDS+",owner_id").eq("id",id).maybeSingle();
    if(result.error||!result.data)return null;
    const session=result.data as unknown as AdminSession;
    const [turns,user]=await Promise.all([client.from(TURNS).select(TURN_FIELDS).eq("session_id",id).order("sequence",{ascending:true}),client.auth.admin.getUserById(session.owner_id)]);
    if(turns.error)return null;
    return {session,turns:turns.data as unknown as NegotiationTurn[],email:user.error?null:user.data.user?.email??null};
  }catch{return null;}
}
export async function readDealPolicies():Promise<DealPolicy[]|null>{
  await requireAdmin();if(!negotiationEnabled())return null;
  try{
    const client=await getAdminSupabase();
    const response=await client.from(POLICIES).select("profile,enabled,auto_quote,single_bps,lot_bps,updated_at");
    return response.error?null:response.data as unknown as DealPolicy[];
  }catch{return null;}
}
export async function saveDealPolicy(input:{profile:NegotiationProfile;enabled:boolean;auto_quote:boolean;single_bps:number[];lot_bps:number[]}):Promise<boolean>{
  const admin=await requireAdmin();
  if(!negotiationWritesEnabled()||!["trade","retail"].includes(input.profile)||typeof input.enabled!=="boolean"||typeof input.auto_quote!=="boolean"||(input.auto_quote&&!input.enabled)||!validSchedule(input.single_bps)||!validSchedule(input.lot_bps))return false;
  try{
    const client=await getAdminSupabase();
    const result=await client.from(POLICIES).upsert({...input,updated_at:new Date().toISOString(),updated_by:admin.id},{onConflict:"profile"});
    return !result.error;
  }catch{return false;}
}
export async function reviewNegotiation(input:{id:string;revision:number;action:"quote"|"close";amount:number|null}):Promise<RpcResult>{
  const admin=await requireAdmin();
  if(!negotiationWritesEnabled()||!validRequestId(input.id)||!Number.isInteger(input.revision)||input.revision<1||
    (input.action!=="quote"&&input.action!=="close")||(input.action==="quote"&&!amountValid(input.amount)))return {code:"invalid"};
  try{
    const client=await getAdminSupabase();
    const result=await client.rpc("poykee_review_negotiation",{p_admin:admin.id,p_session:input.id,p_revision:input.revision,p_action:input.action,p_amount:input.amount});
    return result.error?{code:"unavailable"}:safeRpc(result.data);
  }catch{return {code:"unavailable"};}
}
