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
    assert.match(illustration, new RegExp(`(?:^|\\n)\\s*"?${id}"?: \\{ main: "#[\\da-f]{6}", accent: "#[\\da-f]{6}" \\}`, "i"));
    assert.ok(illustration.includes(`case "${id}"`), `${id} should have a dedicated illustration`);
  }
  assert.match(illustration, /const mainFill = palette\.main/);
  assert.match(illustration, /const accentFill = palette\.accent/);
});

test("service artwork uses recognizable objects for web, photo, and postcard design", () => {
  const webArtwork = illustration.slice(illustration.indexOf('case "desain-web":'), illustration.indexOf('case "copywriting":'));
  const photoArtwork = illustration.slice(illustration.indexOf('case "foto-produk":'), illustration.indexOf('case "desain-web":'));
  const postcardArtwork = illustration.slice(illustration.indexOf('case "kartu-pos":'), illustration.indexOf('case "stiker-label":'));

  assert.match(webArtwork, /rect x=\{13\} y=\{13\} width=\{67\} height=\{45\}/);
  assert.match(webArtwork, /rect x=\{79\} y=\{23\} width=\{24\} height=\{48\}/);
  assert.match(photoArtwork, /circle cx=\{56\} cy=\{52\} r=\{10\}/);
  assert.match(postcardArtwork, /rect x=\{22\} y=\{24\} width=\{76\} height=\{50\}/);
  assert.match(postcardArtwork, /rect x=\{77\} y=\{31\} width=\{13\} height=\{13\}/);
});

test("catalog illustration motion is subtle and respects reduced-motion preferences", () => {
  const hoverMotionStart = styles.indexOf("@media (hover: hover) and (prefers-reduced-motion: no-preference)");
  const hoverMotionEnd = styles.indexOf("\n@media", hoverMotionStart + 1);
  const hoverMotion = styles.slice(hoverMotionStart, hoverMotionEnd);

  assert.notEqual(hoverMotionStart, -1);
  assert.match(hoverMotion, /\.card-lift:hover \.catalog-service-art/);
  assert.match(hoverMotion, /animation: catalog-art-settle 0\.42s/);
});
