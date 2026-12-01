import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../src/components/CatalogBrowser.tsx", import.meta.url), "utf8");
const productCard = source.slice(source.indexOf("function ProductCard("), source.indexOf("export function CatalogBrowser("));
const illustration = readFileSync(new URL("../src/components/ProductIllustration.tsx", import.meta.url), "utf8");
const schema = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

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

test("every seeded catalog service has a colorful illustration palette", () => {
  const seedStart = schema.indexOf("insert into services");
  const seedEnd = schema.indexOf("on conflict (id) do nothing", seedStart);
  const seededServices = schema.slice(seedStart, seedEnd);
  const serviceIds = [...seededServices.matchAll(/^\s*\('([^']+)'/gm)].map(([, id]) => id);

  assert.ok(serviceIds.length > 0, "catalog seed should define services");
  for (const id of serviceIds) {
    assert.match(illustration, new RegExp(`(?:^|\\n)\\s*"?${id}"?: \\{ start: "#[\\da-f]{6}", end: "#[\\da-f]{6}", accent: "#[\\da-f]{6}" \\}`, "i"));
    assert.ok(illustration.includes(`case "${id}"`), `${id} should have a dedicated illustration`);
  }
  assert.match(illustration, /const paintId = `product-art-\$\{useId\(\)/);
  assert.match(illustration, /<linearGradient id=\{\`\$\{paintId\}-main\`\}/);
  assert.match(illustration, /<linearGradient id=\{\`\$\{paintId\}-accent\`\}/);
});

test("catalog illustration motion is subtle and respects reduced-motion preferences", () => {
  const hoverMotionStart = styles.indexOf("@media (hover: hover) and (prefers-reduced-motion: no-preference)");
  const hoverMotionEnd = styles.indexOf("\n@media", hoverMotionStart + 1);
  const hoverMotion = styles.slice(hoverMotionStart, hoverMotionEnd);

  assert.notEqual(hoverMotionStart, -1);
  assert.match(hoverMotion, /\.card-lift:hover \.catalog-service-art/);
  assert.match(hoverMotion, /animation: catalog-art-settle 0\.42s/);
});
