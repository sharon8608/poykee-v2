import Papa from "papaparse";
import type { Product } from "../products";
import { STOCK_FIELDS, assessVerifiedStock, validateStockRow, stockReference, validProductId } from "./verified-stock.ts";

export const INVENTORY_MAX_BYTES=8_000_000;
export const INVENTORY_MAX_ROWS=20000;
export function previewInventoryCsv(text:string, products: Product[], now:Date, maxAgeDays:number){
  if(new TextEncoder().encode(text).length>INVENTORY_MAX_BYTES)throw new Error("CSV exceeds the 8 MB preview limit.");
  const parsed=Papa.parse<Record<string,string>>(text,{header:true,skipEmptyLines:"greedy",transformHeader:header=>header.replace(/^\uFEFF/,"").trim()});
  const headers=parsed.meta.fields||[];
  if(headers.length!==STOCK_FIELDS.length||new Set(headers).size!==headers.length||STOCK_FIELDS.some(field=>!headers.includes(field)))throw new Error("CSV headers must match the verified stock contract exactly.");
  if(parsed.data.length>INVENTORY_MAX_ROWS)throw new Error("CSV exceeds the 20,000-row preview limit.");
  if(parsed.errors.length)throw new Error("CSV parsing failed. Check quoting, headers and the number of columns.");
  const rows=parsed.data.map(row=>Object.fromEntries(STOCK_FIELDS.map(field=>[field,(row[field]??"").trim()])));
  const assessment=assessVerifiedStock(products,rows,now,maxAgeDays);
  const refCounts=new Map<string,number>(),productCounts=new Map<string,number>();
  for(const row of rows){
    const ref=stockReference(row.stock_ref);if(ref)refCounts.set(ref,(refCounts.get(ref)||0)+1);
    if(validProductId(row.product_id))productCounts.set(row.product_id,(productCounts.get(row.product_id)||0)+1);
  }
  const issues:{row:number;reason:string}[]=[];
  rows.forEach((row,index)=>{
    const ref=stockReference(row.stock_ref);
    if((refCounts.get(ref)||0)>1||(productCounts.get(row.product_id)||0)>1)issues.push({row:index+2,reason:"Duplicate physical reference or catalog ID — all conflicting rows excluded."});
    else if(!validateStockRow(row,now))issues.push({row:index+2,reason:"Invalid identity, location, status, timestamp, evidence or catalog link."});
  });
  return {counts:assessment.counts,issues:issues.slice(0,100),issueCount:issues.length};
}
