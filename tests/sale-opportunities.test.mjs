import {test} from "node:test";
import assert from "node:assert/strict";
import {confirmSelection,groupSaleRows,salesFilters,saleHref,validSalePhoto,validatedSaleData} from "../src/lib/inventory/sale-model.ts";
test("filters preserve physical stock and separate opportunity states",()=>{
 const f=salesFilters({stock:"FR",folder:"Rouleaux / Done",state:"uncertain",limit:"100",page:"2"});
 assert.deepEqual(f,{country:"FR",folder:"Rouleaux / Done",state:"uncertain",size:100,page:2});
 assert.match(saleHref(f,3),/stock=FR&folder=Rouleaux\+%2F\+Done&state=uncertain&limit=100&page=3$/);
 assert.equal(salesFilters({stock:"US",state:"constructor",limit:"500",page:"0"}).state,"all");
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
