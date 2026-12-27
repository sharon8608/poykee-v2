import "server-only";
import { getAdminSupabase } from "@/lib/supabase";
import { requireAdmin, tradePortalEnabled, tradeWritesEnabled } from "@/lib/auth/server";
import { actorFromVerifiedUser } from "@/lib/auth/roles";
import { validRequestId } from "./request-model";
import { getAdminStockAssessment, readCompleteTable, REVIEW_TABLE, verifiedStockEnabled } from "./stock-store";
import { buildMatchPreviews, type BuyerPreference, type ConsideredMatch } from "./match-preview";
import { stockReference } from "./verified-stock";

const PAGE_SIZE=15;
async function matchingInputs(){
  await requireAdmin();
  if(!tradePortalEnabled()||!verifiedStockEnabled())throw new Error("Match preview is not enabled");
  const supabase=await getAdminSupabase();
  const [stock,preferences,considered]=await Promise.all([
    getAdminStockAssessment(),
    readCompleteTable<BuyerPreference>(supabase,"poykee_trade_saved_searches","id,owner_id,label,query,art_type,max_usd_cents,created_at",["id"]),
    readCompleteTable<ConsideredMatch>(supabase,REVIEW_TABLE,"owner_id,stock_ref",["owner_id","stock_ref"]),
  ]);
  return {supabase,stock,preferences,considered};
}
async function approvedBuyer(supabase:Awaited<ReturnType<typeof getAdminSupabase>>,id:string){
  if(!validRequestId(id))return null;
  const {data,error}=await supabase.auth.admin.getUserById(id);
  if(error)throw new Error("Buyer verification failed");
  const actor=actorFromVerifiedUser(data.user,{adminIds:process.env.POYKEE_ADMIN_USER_IDS,adminEmail:process.env.POYKEE_ADMIN_EMAIL});
  return actor?.role==="trade"?actor:null;
}
export async function getAdminMatchPreview(days:number,page:number){
  const {supabase,stock,preferences,considered}=await matchingInputs();
  const groups=buildMatchPreviews(stock,preferences,considered,new Date(),days);
  const pages=Math.max(1,Math.ceil(groups.length/PAGE_SIZE));
  const current=Math.max(1,Math.min(pages,page));
  const candidates=groups.slice((current-1)*PAGE_SIZE,current*PAGE_SIZE);
  // Re-check role and email at preview time; a prior saved preference is not
  // proof that the buyer is still approved (and never proves mailing consent).
  const buyers=await Promise.all(candidates.map(async group=>{
    try{
      const actor=await approvedBuyer(supabase,group.ownerId);
      return actor?{...group,email:actor.email}:null;
    }catch{return null;}
  }));
  return {groups:buyers.filter((buyer):buyer is NonNullable<typeof buyer>=>buyer!==null),pages,current,
    hidden:candidates.length-buyers.filter(Boolean).length,eligibleWorks:stock.counts.eligible,candidateGroups:groups.length};
}
export async function markReviewedMatch(ownerId:string,rawRef:string,days:number){
  const admin=await requireAdmin();
  const ref=stockReference(rawRef);
  if(!tradeWritesEnabled()||!verifiedStockEnabled()||!validRequestId(ownerId)||!ref||![7,14,30].includes(days))return false;
  try{
    const {supabase,stock,preferences,considered}=await matchingInputs();
    if(!(await approvedBuyer(supabase,ownerId)))return false;
    const groups=buildMatchPreviews(stock,preferences.filter(p=>p.owner_id===ownerId),considered,new Date(),days);
    if(!groups.some(group=>group.works.some(work=>work.stockRef===ref)))return false;
    const result=await supabase.from(REVIEW_TABLE).upsert({owner_id:ownerId,stock_ref:ref,reviewed_by:admin.id,reviewed_at:new Date().toISOString()},{onConflict:"owner_id,stock_ref"});
    return !result.error;
  }catch{return false;}
}
