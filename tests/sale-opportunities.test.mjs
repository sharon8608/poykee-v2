import {test} from "node:test";
import assert from "node:assert/strict";
import {canConfirmSaleRow,confirmSelection,groupSaleRows,salesFilters,saleHref,validSalePhoto,validatedSaleData,setDisplayedSelections} from "../src/lib/inventory/sale-model.ts";
test("filters preserve physical stock and separate opportunity states",()=>{
 const f=salesFilters({stock:"FR",folder:"Rouleaux / Done",state:"uncertain",limit:"100",page:"2"});
 assert.deepEqual(f,{channel:"global",country:"FR",folder:"Rouleaux / Done",state:"uncertain",size:100,page:2});
 assert.match(saleHref(f,3),/stock=FR&folder=Rouleaux\+%2F\+Done&state=uncertain&limit=100&page=3$/);
 assert.equal(salesFilters({stock:"US",state:"constructor",limit:"500",page:"0"}).state,"opportunity");
});
test("one exact folder, distinct references and at most 100 per confirmation",()=>{
 assert.deepEqual(confirmSelection("France/Rouleaux",["FR-ABC","FR-DEF"]),{folder:"France/Rouleaux",refs:["FR-ABC","FR-DEF"]});
 assert.equal(confirmSelection("",["FR-ABC"]),null);
 assert.equal(confirmSelection("France/Rouleaux",["FR-ABC","FR-ABC"]),null);
 assert.equal(confirmSelection("France/Rouleaux",Array.from({length:101},(_,i)=>"FR-"+i)),null);
 assert.equal(groupSaleRows([{stock:"FR",folder:"Rouleaux"},{stock:"IL",folder:"Rouleaux"}]).length,2);
});
test("only bounded inline JPEGs display",()=>{
 assert.equal(validSalePhoto("data:image/jpeg;base64,/9j/ABC="),"data:image/jpeg;base64,/9j/ABC=");
 for(const bad of ["https://example.com/photo.jpg","data:image/svg+xml;base64,/9j/ABC=","data:image/jpeg;base64,AAAA","data:image/jpeg;base64,/9j/"+"a".repeat(20000)])assert.equal(validSalePhoto(bad),null);
});
test("null draft description stays null and statuses validate",()=>{
 const sample={ref:"FR-1",stock:"FR",folder:"Rouleaux",titre:"Dessin",state:"opportunity",availability:"confirmed",ebay_us:"not_found",poykee:"historical",etsy:"not_found",draft_state:"prepared",draft:{title:"Dessin",market:"US",description:null,reference_price:null}};
 const checked=validatedSaleData({total:1,rows:[sample],counts:{us_candidates:1,listed_any:-1}});
 assert.equal(checked.rows[0].draft.description,null);assert.deepEqual(checked.counts,{us_candidates:1});
 assert.equal(validatedSaleData({total:1,rows:[{...sample,ebay_us:"unknown"}]}),null);
});

test("defaults to the global candidates while retaining explicit all and sold views",()=>{
  assert.equal(salesFilters({}).state,"opportunity");
  assert.equal(salesFilters({}).channel,"global");
  assert.match(saleHref(salesFilters({channel:"ebay_us"}),1),/channel=ebay_us$/);
  assert.equal(saleHref(salesFilters({state:"all"}),1),"/poykee-admin/inventory/opportunites?state=all");
  assert.equal(saleHref(salesFilters({state:"sold"}),1),"/poykee-admin/inventory/opportunites?state=sold");
});
test("sold groups cannot be selected and pending drafts carry verified fields",()=>{
 const r={ref:"FR-2",stock:"FR",folder:"Dossier 8",titre:"Portrait",state:"uncertain",availability:"unconfirmed",ebay_us:"not_found",poykee:"historical",etsy:"not_found",sold:false,technique:"Encre",dimensions:"30 × 20 cm",period:"XIXe",prices:[{price:"99",currency:"USD",market:"US",channel:"ebay",source:"Seller Hub",date:"2026-12-25"}],draft_state:"pending_confirmation",draft:{market:"US",title:"Portrait",description:null,reference_price:"99",currency:"USD"}};
 const result=validatedSaleData({total:1,rows:[r],counts:{sold:6}});
 assert.equal(result.rows[0].prices[0].source,"Seller Hub");assert.equal(result.counts.sold,6);
 assert.equal(canConfirmSaleRow(r),true);assert.equal(canConfirmSaleRow({...r,sold:true,state:"sold"}),false);
 assert.equal(canConfirmSaleRow({...r,availability:"confirmed"}),false);
 assert.equal(validatedSaleData({total:1,rows:[{...r,prices:[{price:{}}]}]}),null);
});

test("check-all changes only eligible refs of the supplied folder, never the physical attestation",()=>{
 const first=[{checked:false},{checked:false}], other=[{checked:false}], attestation={checked:false};
 const form={querySelectorAll(selector){
  assert.equal(selector,'input[type="checkbox"][name="refs"]:not(:disabled)');
  return first;
 }};
 setDisplayedSelections(form,true);assert.deepEqual(first.map(x=>x.checked),[true,true]);
 assert.equal(other[0].checked,false);assert.equal(attestation.checked,false);
 setDisplayedSelections(form,false);assert.deepEqual(first.map(x=>x.checked),[false,false]);
});

test("marketplace selectors are closed and preserve filters and pagination",()=>{
 const v=salesFilters({channel:"etsy",stock:"IL",folder:"Tirages",state:"all"});
 assert.equal(v.channel,"etsy");
 assert.match(saleHref(v,3),/channel=etsy&stock=IL&folder=Tirages&state=all&page=3$/);
 assert.equal(salesFilters({channel:"poykee"}).channel,"poykee");
 for(const channel of ["__proto__","constructor","other",["etsy","poykee"]])
  assert.equal(salesFilters({channel}).channel,"global");
});
test("non-USA draft preserves sourced data without requiring a US market or price",()=>{
 const row={ref:"IL-1",stock:"IL",folder:"Tirages",titre:null,state:"opportunity",availability:"unconfirmed",ebay_us:"listed",poykee:"not_found",etsy:"not_found",draft_state:"pending_confirmation",draft:{title:"Estampe",market:"Poykee",reference_price:null,description:null}};
 const result=validatedSaleData({total:1,rows:[row],counts:{channel_candidates:1}});
 assert.equal(result.counts.channel_candidates,1);
 assert.equal(result.rows[0].draft.reference_price,null);
 assert.equal(validatedSaleData({total:1,rows:[{...row,draft:{...row.draft,market:{}}}]}),null);
});

test("global eligibility is a bounded set of real channels; holds cannot be confirmed",()=>{
 const row={ref:"IL-1",stock:"IL",folder:"Tirages",titre:null,state:"opportunity",availability:"unconfirmed",ebay_us:"not_found",poykee:"not_found",etsy:"not_found",draft_state:"blocked"};
 const data=(eligible_channels,sync_state)=>validatedSaleData({total:1,rows:[{...row,eligible_channels,sync_state}]});
 assert.deepEqual(data(["ebay_us","etsy"],"unconfirmed").rows[0].eligible_channels,["ebay_us","etsy"]);
 assert.equal(data(["global"],"unconfirmed"),null);
 assert.equal(data(["etsy","etsy"],"unconfirmed"),null);
 assert.equal(data(["etsy"],"synced"),null);
 assert.equal(canConfirmSaleRow(row),true);
 assert.equal(canConfirmSaleRow({...row,sync_state:"conflict"}),true);
 assert.match(saleHref(salesFilters({state:"sync_conflict"}),1),/state=sync_conflict$/);
 for(const sync_state of ["sale_hold","confirmed_private"])assert.equal(canConfirmSaleRow({...row,sync_state}),false);
});
