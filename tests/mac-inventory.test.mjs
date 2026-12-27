import test from "node:test";
import assert from "node:assert/strict";
import {parseMacRegister,planImport,buildMatrix,canonical,ETSY_ACCOUNT} from "../src/lib/inventory/mac-register.ts";
const now=new Date("2026-12-27T12:00:00Z"),time="2026-12-27T11:00:00Z";
const id="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
const fields=["Référence","Emplacement","Photo Mac","Identité / preuve","ID Supabase","Titre catalogue","Disponibilité physique","Statut commercial","ID eBay","Classe de preuve eBay","Prix eBay","Devise eBay","Compte eBay","ID Etsy vérifié","Statut preuve Etsy","Prix Etsy (unité de vente)","Devise Etsy","Date de vérification physique","Preuve disponibilité physique","Date de mise à jour","Contradictions ou restrictions"];
const row={"Référence":"IL-123","Emplacement":"ISRAEL/A/DONE","Photo Mac":"ISRAEL/A/DONE/1.jpg","Identité / preuve":"Photo Poykee ↔ photo Mac","ID Supabase":id,"Titre catalogue":"Religious painting","Disponibilité physique":"Non vérifiée","Statut commercial":"Exploitable sur dossier","ID eBay":"167151817993.0","Classe de preuve eBay":"Photo eBay","Prix eBay":"270.0","Devise eBay":"USD","ID Etsy vérifié":"4626171897.0","Statut preuve Etsy":"Photo confirmée côte à côte","Prix Etsy (unité de vente)":"75.0","Devise Etsy":"USD"};
const csv=(...rows)=>[fields.join(","),...rows.map(r=>fields.map(k=>'"'+String(r[k]??"").replaceAll('"','""')+'"').join(","))].join("\n");
const p={id,slug:"religious",title:"Religious painting",sku:"SKU",description:"Oil on canvas",price:22500,imageUrls:["https://example.com/a.jpg"],published:true,inventory:1,category:"Paintings"};
const base=(o={})=>({catalog:[p],listings:[],stocks:[],metadata:[],...o});
const input=(...rows)=>parseMacRegister(csv(...rows),time,now);
const stock=(src,status=src.snapshot.status)=>({stock_ref:src.ref,product_id:src.snapshot.productId,location:src.snapshot.location,status,checked_at:src.sourceUpdatedAt,first_verified_at:null,catalog_linked_at:src.sourceUpdatedAt,evidence_ref:"mac:test",source_updated_at:src.sourceUpdatedAt,source_snapshot:src.snapshot});
test("legacy Mac columns and floating display IDs, no physical stock inference or account guessing",()=>{
  const parsed=input(row),r=parsed.rows[0];assert.equal(r.snapshot.status,"unverified");assert.equal(r.snapshot.observations[1].listingId,"167151817993");assert.equal(r.snapshot.observations[1].channel,"ebay_unassigned");assert.equal(r.snapshot.observations[2].listingId,"4626171897");assert.equal(planImport(parsed,base()).counts.new,1);
  const m=buildMatrix(base(),planImport(parsed,base()),now)[0];assert.equal(m.cells.poykee.state,"published");assert.equal(m.cells.oldmasterart.state,"not_observed");assert.equal(m.cells.etsy.state,"linked_unknown");assert.equal(m.publicationReview,false);
});
test("actual Etsy account ID, existing linked observations and incompatible catalogue IDs",()=>{
 const l={provider:"etsy",account:ETSY_ACCOUNT,listingId:"4626171897",marketplace:"",title:"Art",sku:"",imageUrls:[],priceMinor:10000,currency:"USD",quantity:1,status:"active",observedAt:time,origin:"database",linkedProductId:null,orderIds:[]};
 const plan=planImport(input(row),base({listings:[l]}));const m=buildMatrix(base({listings:[l]}),plan,now)[0];assert.equal(m.cells.etsy.state,"published");assert.equal(m.cells.etsy.prices.length,2);
 assert.equal(planImport(input(row),base({listings:[{...l,linkedProductId:other}]})).counts.review,1);
});
test("duplicate ref, product, Mac path, or same marketplace ID across rows block",()=>{
 for(const variant of [{...row},{...row,"Référence":"IL-456"},{...row,"Référence":"IL-456","ID Supabase":"","Photo Mac":"ISRAEL/A/DONE/2.jpg"}])assert.equal(planImport(input(row,variant),base()).counts.review,2);
});
test("no ID synthesis from titles, exact source proof and full path consistency",()=>{
 assert.equal(planImport(input({...row,"ID Supabase":other}),base()).counts.review,1);
 assert.equal(input({...row,"Photo Mac":"FRANCE/1.jpg"}).rows[0].issues.length>0,true);
 assert.equal(input({...row,"ID eBay":"1.67e11"}).rows[0].issues.length>0,true);
 assert.equal(input({...row,"Référence":"Etsy 4626171897"}).rows[0].ref,"ETSY-4626171897");
});
test("incremental update, canonical JSON equality, replay and out of order safeguards",()=>{
 const original=input(row).rows[0],stored=stock(original);
 assert.equal(planImport(input(row),base({stocks:[stored]})).counts.unchanged,1);
 const changed={...row,"Titre catalogue":"Changed"};
 assert.equal(planImport(input(changed),base({stocks:[stored]})).counts.review,1);
 const later=parseMacRegister(csv(changed),"2026-12-27T11:30:00Z",now);
 assert.equal(planImport(later,base({stocks:[stored]})).counts.update,1);
 assert.equal(planImport(parseMacRegister(csv(changed),"2026-12-26T11:30:00Z",now),base({stocks:[stored]})).counts.stale,1);
 assert.equal(canonical({b:1,a:2}),canonical({a:2,b:1}));
});
test("availability needs explicit physical date and evidence; sale or reservation never reactivated",()=>{
 const unverified=input({...row,"Disponibilité physique":"Disponible"}).rows[0];assert.equal(unverified.snapshot.status,"unverified");
 const confirmed={...row,"Disponibilité physique":"Disponible","Date de vérification physique":"2026-12-27T10:00:00Z","Preuve disponibilité physique":"Contrôle manuel","Compte eBay":"OldMasterArt"};
 const parsed=input(confirmed);assert.equal(parsed.rows[0].snapshot.status,"available");assert.equal(buildMatrix(base(),planImport(parsed,base()),now)[0].publicationReview,true);
 const sold=stock(input(row).rows[0],"sold");assert.equal(planImport(parsed,base({stocks:[sold]})).counts.review,1);
 assert.equal(buildMatrix(base(),planImport(input({...confirmed,"Contradictions ou restrictions":"Dimensions incertaines"}),base()),now)[0].publicationReview,false);
});
test("metadata collision, no deletion from partial export and no recovery from older sold evidence",()=>{
 const parsed=input(row),existing=stock(parsed.rows[0]);assert.equal(planImport(parsed,base({metadata:[{product_id:other,storage_reference:"IL-123",storage_country:"IL"}]})).counts.review,1);
 const plan=planImport(input({...row,"Référence":"FR-5","Emplacement":"FRANCE/A","Photo Mac":"FRANCE/A/1.jpg","ID Supabase":"","ID eBay":"","ID Etsy vérifié":""}),base({stocks:[existing]}));
 assert.equal(buildMatrix(base({stocks:[existing]}),plan,now).some(r=>r.ref==="IL-123"),true);
});

test("legacy SKU metadata with no physical country is not a physical reference",()=>{
 const parsed=input(row);assert.equal(planImport(parsed,base({metadata:[{product_id:id,storage_reference:p.sku,storage_country:null}]})).counts.new,1);
 assert.equal(planImport(parsed,base({metadata:[{product_id:id,storage_reference:"FR-OTHER",storage_country:null}]})).counts.review,1);
});
