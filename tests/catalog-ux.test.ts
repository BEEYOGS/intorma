import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../src/components/CatalogBrowser.tsx", import.meta.url), "utf8");
const productCard = source.slice(source.indexOf("function ProductCard("), source.indexOf("export function CatalogBrowser("));

test("catalog card controls are not nested inside navigation links", () => {
  const links = productCard.match(/<Link\b[\s\S]*?<\/Link>/g) ?? [];
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.doesNotMatch(link, /<(?:button|input|select|textarea)\b/);
  }
});

test("favorite and copy-link actions remain independent from opening a service", () => {
  assert.match(productCard, /onClick=\{\(\) => onToggleFavorite\(service\.id\)\}/);
  assert.match(productCard, /navigator\.clipboard\.writeText\(`\$\{window\.location\.origin\}\$\{orderHref\}`\)/);
  assert.match(productCard, /Salin tautan/);
});
