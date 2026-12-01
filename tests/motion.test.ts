import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const pkg = source("package.json");
const motion = source("src/lib/motion.ts");
const effects = source("src/components/MotionEffects.tsx");
const art = source("src/components/HeroMotionArt.tsx");
const layout = source("src/app/layout.tsx");
const home = source("src/app/page.tsx");
const devConsole = source("src/components/DevConsole.tsx");
const css = source("src/app/globals.css");
const sw = source("public/sw.js");

test("GSAP dependency is pinned to the free public release", () => {
  const manifest = JSON.parse(pkg) as { dependencies: Record<string, string> };
  assert.equal(manifest.dependencies.gsap, "^3.15.1");
});

test("motion registers only GSAP plugins that fit a form-heavy app", () => {
  for (const plugin of [
    "ScrollTrigger",
    "ScrollToPlugin",
    "DrawSVGPlugin",
    "MotionPathPlugin",
    "SplitText",
    "Flip",
    "Observer",
    "CustomEase",
  ]) {
    assert.match(motion, new RegExp(`\\b${plugin}\\b`), `missing plugin ${plugin}`);
  }
  for (const plugin of [
    "ScrollSmoother",
    "Draggable",
    "InertiaPlugin",
    "MotionPathHelper",
    "ScrambleTextPlugin",
    "Physics2DPlugin",
    "PhysicsPropsPlugin",
    "GSDevTools",
  ]) {
    assert.doesNotMatch(motion, new RegExp(`\\b${plugin}\\b`), `avoid plugin ${plugin}`);
  }
  assert.match(motion, /typeof window === "undefined"/);
});

test("global motion is client-only, reduced-motion aware, and fully cleaned up", () => {
  assert.match(effects, /^"use client";/);
  assert.match(effects, /prefers-reduced-motion: no-preference/);
  assert.match(effects, /gsap\.matchMedia\(\)/);
  assert.match(effects, /mm\?\.revert\(\);/);
  assert.match(effects, /new MutationObserver\(schedule\)/);
  assert.match(effects, /document\.querySelector\("\[data-motion\]"\)/);
  assert.match(effects, /typeof window === "undefined" \? useEffect : useLayoutEffect/);
  assert.match(effects, /aria: "auto"/);
  assert.match(effects, /drawSVG: 0/);
  assert.match(effects, /motionPath:/);
  assert.match(effects, /scrollTo: \{ y: destination/);
  assert.match(effects, /classList\.contains\("skip-link"\)/);
  assert.match(effects, /destination\.focus\(\{ preventScroll: true \}\)/);
  assert.match(effects, /onInterrupt: restore/);
  assert.match(effects, /classList\.add\("gsap-motion"\)/);
  assert.match(effects, /\[data-motion='stagger'\],\[data-motion-stagger\]/);
});

test("motion never reads secrets or mutates form fields", () => {
  for (const file of [motion, effects, art]) {
    assert.doesNotMatch(file, /process\.env/);
    assert.doesNotMatch(file, /localStorage|sessionStorage/);
    assert.doesNotMatch(file, /\.value\s*=/);
  }
});

test("decorative hero art is hidden from assistive technology", () => {
  assert.match(art, /aria-hidden="true"/);
  assert.match(art, /focusable="false"/);
  assert.match(art, /data-motion="hero-art"/);
  assert.doesNotMatch(art, /<title|<desc/);
});

test("home motion targets real server-rendered data, not invented numbers", () => {
  assert.match(layout, /<MotionEffects \/>/);
  assert.match(home, /data-motion="headline"/);
  assert.match(home, /data-motion="hero-section"/);
  assert.match(home, /data-motion="reveal"/);
  assert.match(home, /data-motion="stagger"/);
  assert.match(home, /data-motion="count">\{featuredServices\.length\}/);
  assert.match(home, /data-motion="count">\{services\.length\}/);
  assert.doesNotMatch(home, /stats\./);
  assert.match(home, /href="#layanan"/);
  assert.match(home, /id="layanan"/);
});

test("console tab transitions use Flip without replacing React state", () => {
  assert.match(devConsole, /from "gsap\/Flip"/);
  assert.match(devConsole, /panelFlipState\.current = Flip\.getState/);
  assert.match(devConsole, /Flip\.from\(state/);
  assert.match(devConsole, /function activateTab\(/);
  const tablist = devConsole.slice(devConsole.indexOf('role="tablist"'));
  const tablistEnd = tablist.indexOf("</div>");
  const tabs = tablist.slice(0, tablistEnd > -1 ? tablistEnd : tablist.length);
  assert.match(tabs, /onClick=\{\(\) => activateTab\(item\.id\)\}/);
  assert.doesNotMatch(tabs, /setTab\(/);
});

test("reduced-motion CSS remains the final safety net", () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /animation-duration: 0\.01ms !important/);
  assert.match(css, /scroll-behavior: auto !important/);
  assert.match(css, /\.motion-word-mask \{[\s\S]*overflow: clip/);
  assert.match(css, /\.gsap-motion \[data-motion\^="reveal"\]/);
});

test("service worker cache is bumped for the motion release", () => {
  assert.match(sw, /const CACHE = "intorma-v54";/);
  assert.doesNotMatch(sw, /intorma-v53/);
});
