import test from "node:test";
import assert from "node:assert/strict";
import config from "../next.config.ts";

test("only three exact public legacy pages redirect permanently", async () => {
  const rules = await config.redirects();
  assert.deepEqual(rules, [
    {source:"/about-us",destination:"/about",permanent:true},
    {source:"/painting",destination:"/products?category=paintings",permanent:true},
    {source:"/prints",destination:"/products?category=prints",permanent:true},
  ]);
  assert.ok(rules.every(rule=>!rule.source.includes(":")&&!rule.source.includes("*")));
});
