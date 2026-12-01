import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const css = source("src/app/globals.css");
const homepage = source("src/app/page.tsx");
const catalog = source("src/components/CatalogBrowser.tsx");
const scrollProgress = source("src/components/ScrollProgress.tsx");
const motionStyles = css.slice(css.indexOf("/* GSAP-inspired motion"), css.indexOf("/* Garis alur"));

test("storefront motion uses the existing brand and progressive scroll timelines", () => {
  assert.match(motionStyles, /@supports \(animation-timeline: view\(\)\)/);
  assert.match(motionStyles, /animation-range: entry 0% entry 42%/);
  assert.match(homepage, /className="hero-motion/);
  assert.match(homepage, /className="hero-showcase card"/);
  assert.match(homepage, /data-motion="reveal"/);
  assert.match(catalog, /data-motion="reveal"/);
  assert.match(scrollProgress, /scroll-progress-fill/);
});

test("custom movement is disabled when reduced motion is requested", () => {
  const reducedMotion = motionStyles.slice(motionStyles.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reducedMotion, /\.hero-motion::before/);
  assert.match(reducedMotion, /\[data-motion="reveal"\]/);
  assert.match(reducedMotion, /animation: none !important/);
  assert.match(reducedMotion, /transform: none/);
});
