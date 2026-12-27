import "server-only";
import {createHash} from "node:crypto";
import {getAdminSupabase} from "@/lib/supabase";
import {getMarketplaceWorkbench} from "@/lib/marketplaces/workbench-store";
import {readCompleteTable} from "@/lib/concierge/stock-store";
import {previewLocked} from "@/lib/preview-safety";
import {canonical,parseMacRegister,planImport,buildMatrix,type Baseline,type StockRow,type MetadataIdentity,type Plan} from "./mac-register";
const fields="stock_ref,product_id,location,status,checked_at,first_verified_at,catalog_linked_at,evidence_ref,source_updated_at,source_snapshot";
export async function inventoryBaseline():Promise<{baseline:Baseline;schemaReady:boolean}>{
  const client=await getAdminSupabase();
  const [catalogData,metadata,probe]=await Promise.all([
    getMarketplaceWorkbench(),
    readCompleteTable<MetadataIdentity>(client,"product_metadata","product_id,storage_reference,storage_country",["product_id"]),
    client.from("poykee_verified_stock").select(fields).limit(1)
  ]);
  const missing=probe.error&&["PGRST205","42703","42P01","PGRST204"].includes(probe.error.code);
  if(probe.error&&!missing)throw new Error("Stock inaccessible");
  const stocks=missing?[]:await readCompleteTable<StockRow>(client,"poykee_verified_stock",fields,["stock_ref"]);
  return{baseline:{catalog:catalogData.catalog,listings:catalogData.listings,metadata,stocks},schemaReady:!missing};
}
export function inventoryWriteEnabled(){return !previewLocked()&&process.env.POYKEE_MAC_IMPORT_WRITES_ENABLED==="true";}
export async function previewMacImport(csv:string,exportTime:string){
  const {baseline,schemaReady}=await inventoryBaseline();
  const now=new Date(),source=parseMacRegister(csv,exportTime,now),plan=planImport(source,baseline);
  // The digest binds every decision and database row read by the planner; not
  // just the upload. Changes since preview invalidate the approval.
  const digest=createHash("sha256").update(canonical({plan,baseline})).digest("hex");
  return{plan,digest,schemaReady,writesEnabled:schemaReady&&inventoryWriteEnabled(),matrix:buildMatrix(baseline,plan,now)};
}
export async function applyMacImport(plan:Plan,digest:string,actorId:string){
  if(!inventoryWriteEnabled())throw new Error("Writes disabled");
  const changes=plan.rows.filter(r=>r.action==="new"||r.action==="update");
  if(!changes.length)return{changed:0};
  const client=await getAdminSupabase();
  const result=await client.rpc("poykee_apply_mac_inventory",{p_digest:digest,p_actor:actorId,p_exported_at:plan.exportedAt,p_changes:changes});
  if(result.error)throw new Error("Atomic inventory import rejected");
  return{changed:changes.length,skipped:plan.counts.review+plan.counts.stale};
}
