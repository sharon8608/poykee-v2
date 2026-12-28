import type {Product} from "../products";
import type {SavedSearch} from "./saved-search.ts";
import {parseCriteria,searchArtworks} from "./search.ts";
export function savedSearchMatches(products:Product[],search:SavedSearch){
 const criteria=parseCriteria(search.query,search.art_type,search.max_usd_cents===null?"":String(search.max_usd_cents/100));
 return searchArtworks(products,criteria).filter(p=>p.price>0&&Number.isFinite(p.price));
}
export function newMatchIds(current:string[],previous:string[]):string[]{
 const prior=new Set(previous);return [...new Set(current)].filter(id=>!prior.has(id));
}
