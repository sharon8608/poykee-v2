import { test } from "node:test";
import assert from "node:assert/strict";
import { inventoryFilters, inventoryUrl, verifiedOfferUrl, checkedInventoryPage } from "../src/lib/inventory/browse-model.ts";

test("stock filters and pagination have explicit upper bounds", () => {
  const f = inventoryFilters({stock:"FR",q:"  Clémence & art  ", missing:"dimensions", limit:"200",page:"400"});
  assert.deepEqual(f,{country:"FR",query:"Clémence & art",missing:"dimensions",limit:200,page:400});
  assert.match(inventoryUrl(f,401), /stock=FR&q=Cl%C3%A9mence\+%26\+art&missing=dimensions&limit=200&page=401/);
  assert.deepEqual(inventoryFilters({stock:"US", q:"x".repeat(200), missing:"constructor",limit:"999",page:"NaN"}),
   {country:null,query:"x".repeat(120),missing:null,limit:50,page:1});
  assert.equal(inventoryFilters({page:["1","2"],q:["secret"]}).query,"");
});
test("only verified marketplace listing URLs are clickable", () => {
  assert.equal(verifiedOfferUrl("https://www.ebay.fr/itm/287528375780?tracking=1"),"https://www.ebay.fr/itm/287528375780");
  assert.equal(verifiedOfferUrl("https://www.etsy.com/listing/4626156387"),"https://www.etsy.com/listing/4626156387");
  for(const bad of ["javascript:alert(1)","http://ebay.fr/itm/287528375780","https://ebay.fr.evil.com/itm/287528375780",
    "https://evil@ebay.fr/itm/287528375780","https://ebay.fr:81/itm/287528375780","https://www.ebay.com/sh/ord"]) assert.equal(verifiedOfferUrl(bad),null);
});
test("invalid and oversized backend result fail closed", () => {
  const valid = {total:1,rows:[{ref:"IL-A",stock:"IL",missing:["period"],offers:[{canal:"ebay",id_offre:"166731153080"}]}]};
  assert.equal(checkedInventoryPage(valid),valid);
  assert.equal(checkedInventoryPage({total:1,rows:[{ref:"IL-A",missing:["period"],offers:[]}]}),null);
  assert.equal(checkedInventoryPage({total:2,rows:[{...valid.rows[0],offers:[null]}]}),null);
  assert.equal(checkedInventoryPage({total:201,rows:Array(201).fill(valid.rows[0])}),null);
  assert.deepEqual(checkedInventoryPage({total:0,rows:[]}),{total:0,rows:[]});
});
