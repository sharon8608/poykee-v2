import type {Product} from "../products";
import {createHash} from "node:crypto";
import {localizeDimensions} from "../dimensions.ts";
export type Approval={product_id:string;fingerprint:string;condition:"used"|"new"|"refurbished";identifiers_absent:boolean};
export const fingerprint=(p:Product)=>createHash("sha256").update(JSON.stringify([p.id,p.slug,p.name,p.description,p.price,p.imageUrls])).digest("hex");
export function merchantIssues(p:Product):string[]{
 const issues:string[]=[];
 if(!p.visible||p.inventory<=0)issues.push("catalogue_unavailable");
 if(!Number.isFinite(p.price)||p.price<=0)issues.push("price");
 if(!p.name.trim())issues.push("title");
 if(!p.description.trim())issues.push("description");
 if(!p.imageUrls[0]?.startsWith("https://"))issues.push("image");
 // Lengths above Google's limit demand review rather than silently dropping
 // potentially relevant attribution or condition information.
 if(localizeDimensions(p.name,"en").length>150)issues.push("title_length");
 if(localizeDimensions(p.description,"en").length>5000)issues.push("description_length");
 return issues;
}
export function eligibleMerchantProduct(p:Product){return merchantIssues(p).length===0;}
export function merchantDiagnostics(products:Product[]){
 const byIssue:Record<string,number>={};
 for(const product of products)for(const issue of merchantIssues(product))byIssue[issue]=(byIssue[issue]||0)+1;
 return {count:products.length,eligible:products.filter(eligibleMerchantProduct).length,byIssue};
}
const escapeXml=(s:unknown)=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[m]!);
const el=(name:string,value:unknown)=>"<g:"+name+">"+escapeXml(value)+"</g:"+name+">";
export function merchantItems(verified:Product[],approvals:Approval[]){
 const byId=new Map(approvals.map(a=>[a.product_id,a]));
 return verified.flatMap(p=>{
   const a=byId.get(p.id);
   // Explicit individual approvals only; price, title, description or image
   // changes invalidate approval. No inferred GTIN, condition, stock, shipping.
   if(!eligibleMerchantProduct(p)||!a||a.fingerprint!==fingerprint(p)||a.identifiers_absent!==true||!["used","new","refurbished"].includes(a.condition))return [];
   return [{product:p,approval:a}];
 });
}
export function merchantXml(verified:Product[],approvals:Approval[]){
 const items=merchantItems(verified,approvals).map(({product:p,approval:a})=>"<item>"+el("id",p.id)+el("title",localizeDimensions(p.name,"en").slice(0,150))+el("description",localizeDimensions(p.description,"en").slice(0,5000))+el("link","https://poykee.com/products/"+encodeURIComponent(p.slug))+el("image_link",p.imageUrls[0])+p.imageUrls.slice(1,11).map(i=>el("additional_image_link",i)).join("")+el("availability","in_stock")+el("condition",a.condition)+el("price",p.price.toFixed(2)+" USD")+el("identifier_exists","no")+"</item>").join("");
 return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Poykee</title><link>https://poykee.com</link><description>Individually approved and verified Poykee artworks</description>'+items+'</channel></rss>';
}
