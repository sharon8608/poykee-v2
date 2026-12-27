import { artTypes, parseCriteria } from "./search.ts";
import { moneyToCents } from "./request-model.ts";
export type SavedSearch = {
  id: string; label: string; query: string; art_type: string; max_usd_cents: number | null; created_at: string;
};
export type NewSavedSearch = Pick<SavedSearch,"label"|"query"|"art_type"|"max_usd_cents">;
export function validateSavedSearch(input: {label:unknown;query:unknown;type:unknown;max:unknown}): NewSavedSearch | null {
  if (typeof input.label!=="string"||typeof input.query!=="string"||typeof input.type!=="string"||typeof input.max!=="string") return null;
  const label=input.label.trim(),query=input.query.trim(),type=input.type.trim(),max=input.max.trim();
  if(!label||label.length>80||query.length>240||label.includes("\u0000")||query.includes("\u0000")||
    (type&&!artTypes.some(item=>item.value===type)))return null;
  const cents=max?moneyToCents(max):null;
  if(max&&cents===null)return null;
  const criteria=parseCriteria(query,type,max);
  if(criteria.issue||(!criteria.artType&&!criteria.subjects.length&&!criteria.terms.length&&criteria.maxPrice===null))return null;
  return {label,query,art_type:type,max_usd_cents:cents};
}
export function savedSearchHref(search: Pick<SavedSearch,"query"|"art_type"|"max_usd_cents">) {
  const params = new URLSearchParams();
  if(search.query)params.set("q",search.query);
  if(search.art_type)params.set("type",search.art_type);
  if(search.max_usd_cents!==null)params.set("max",(search.max_usd_cents/100).toFixed(2));
  return "/find?"+params.toString();
}
