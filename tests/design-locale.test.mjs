import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLocale } from "../src/lib/i18n/locale.ts";
import { translator } from "../src/lib/i18n/messages.ts";
import { readFileSync } from "node:fs";
test("language is explicitly allowlisted, defaults to English and has a French translation",()=>{
  assert.equal(normalizeLocale("fr"),"fr");assert.equal(normalizeLocale("FR"),"en");assert.equal(normalizeLocale("https://bad.invalid"),"en");
  assert.equal(translator("en")("My account"),"My account");assert.equal(translator("fr")("My account"),"Mon compte");
  assert.equal(translator("fr")("Find me an artwork"),"Trouvez-moi une œuvre");assert.equal(translator("fr")("SKU123"),"SKU123");
});
test("the supplied brand asset is WebP and a real logo is used",()=>{
  const b=readFileSync(new URL("../public/poykee-logo.webp",import.meta.url));
  assert.equal(b.toString("ascii",0,4),"RIFF");assert.equal(b.toString("ascii",8,12),"WEBP");
  const header=readFileSync(new URL("../src/components/SiteHeader.tsx",import.meta.url),"utf8");
  assert.match(header,/\/poykee-logo\.webp/);assert.match(header,/href="\/account"/);
});
test("homepage hero is an artwork-free editorial background with a restrained brand accent",()=>{
  const home=readFileSync(new URL("../src/app/page.tsx",import.meta.url),"utf8");
  const css=readFileSync(new URL("../src/app/globals.css",import.meta.url),"utf8");
  const hero=home.slice(home.indexOf('<section className="poykee-hero'),home.indexOf('<section className="border-b border-neutral-200">'));
  assert.match(hero,/poykee-hero-content/);
  assert.match(hero,/href="\/products"/);assert.match(hero,/href="\/find"/);
  assert.doesNotMatch(hero,/<Image|<img|imageUrls|background-image|url\(/);
  assert.match(css,/\.poykee-hero \{/);
  assert.match(css,/--poykee-accent:#78383f/);assert.match(css,/\.poykee-hero-content \{/);assert.doesNotMatch(css,/\.poykee-hero::before|\.poykee-hero::after/);
  assert.doesNotMatch(css,/\.poykee-hero[^}]*url\(/);
  assert.match(home,/<ProductGrid products=\{products\}/);
});
