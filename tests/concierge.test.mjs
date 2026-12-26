import assert from "node:assert/strict";
import test from "node:test";
import { parseCriteria, searchArtworks } from "../src/lib/concierge/search.ts";

const base = { visible: true, inventory: 1, imageUrls: ["https://i.ebayimg.com/test.jpg"], description: "", sku: "" };
const work = (id, name, collection, price, more = {}) => ({ ...base, id, slug: id, name, collection: [collection], price, ...more });
const stock = [
  work("mary", "Madonna and Child", "Paintings", 320),
  work("jesus", "Christ on the Cross", "Paintings", 150),
  work("boundary", "Religious Painting", "Paintings", 400),
  work("print", "Madonna engraving after a painting", "Prints", 120),
  work("sold", "Religious painting", "Paintings", 100, { inventory: 0 }),
  work("hidden", "Madonna", "Paintings", 150, { visible: false }),
  work("no-image", "Madonna", "Paintings", 150, { imageUrls: [] }),
  work("unknown-price", "Madonna", "Paintings", 0),
  work("landscape", "French landscape", "Paintings", 220),
  work("portrait", "French portrait", "Drawings", 200),
  work("nude", "Academic nude", "Drawings", 120),
  work("expensive", "Holy Family", "Paintings", 800),
  work("saintword", "Saintly landscape", "Paintings", 150),
];
const ids = (q, type="", max="") => searchArtworks(stock, parseCriteria(q,type,max)).map(p=>p.id).sort();

test("English religious paintings under $400 enforce category, budget and visibility", () => {
  assert.deepEqual(ids("Religious paintings under $400"), ["jesus","mary"]);
});
test("French accented query yields the same matches", () => {
  assert.deepEqual(ids("Je cherche une peinture religieuse à moins de 400 dollars"), ["jesus","mary"]);
});
test("inclusive price and explicit tighter maximum", () => {
  assert.deepEqual(ids("religious paintings up to $400"), ["boundary","jesus","mary"]);
  assert.deepEqual(ids("religious paintings under $400", "", "200"), ["jesus"]);
});
test("specific named subject is not expanded to unrelated topics", () => {
  assert.deepEqual(ids("Madonna paintings under $400"), ["mary"]);
});
test("portrait and nude searches", () => {
  assert.deepEqual(ids("French portraits under $250"), ["portrait"]);
  assert.deepEqual(ids("Nude drawings"), ["nude"]);
});
test("wrong currency, invalid numbers, ambiguous alternatives reject instead of showing unrelated results", () => {
  for (const q of ["religious painting under €400", "painting or drawing", "painting without religious subjects", "painting under $1,000", "painting over $400"]) {
    assert.ok(parseCriteria(q).issue, q);
    assert.deepEqual(ids(q), []);
  }
  assert.ok(parseCriteria("religious painting", "", "-2").issue);
  assert.ok(parseCriteria("drawing", "paintings").issue);
});
test("empty or unmatched search never falls back to the entire inventory", () => {
  assert.deepEqual(ids(""), []);
  assert.deepEqual(ids("Rembrandt paintings"), []);
});
test("budget-only search omits unknown/zero prices", () => {
  assert.deepEqual(ids("", "paintings", "200"), ["jesus","saintword"]);
});
