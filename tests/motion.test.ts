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
const site = source("src/lib/site.ts");

test("GSAP dependency is pinned to the free public release", () => {
  const manifest = JSON.parse(pkg) as { dependencies: Record<string, string> };
  assert.equal(manifest.dependencies.gsap, "^3.15.1");
});

test("all requested GSAP plugins are registered once", () => {
  for (const plugin of [
    "ScrollTrigger",
    "ScrollSmoother",
    "ScrollToPlugin",
    "DrawSVGPlugin",
    "MorphSVGPlugin",
    "MotionPathPlugin",
    "MotionPathHelper",
    "Flip",
    "Draggable",
    "InertiaPlugin",
    "Observer",
    "SplitText",
    "ScrambleTextPlugin",
    "TextPlugin",
    "Physics2DPlugin",
    "PhysicsPropsPlugin",
    "GSDevTools",
    "CustomEase",
  ]) {
    assert.match(motion, new RegExp(`\\b${plugin}\\b`), `missing plugin ${plugin}`);
  }
  assert.match(motion, /if \(registered \|\| typeof window === "undefined"\) return;/);
  assert.match(motion, /gsap\.registerPlugin\(/);
});

test("smooth scroll stays off while native scrolling and sticky navigation are required", () => {
  assert.match(motion, /ScrollSmoother/);
  assert.doesNotMatch(effects, /ScrollSmoother\.create/);
  assert.match(effects, /scrollTo:\s*\{\s*y:\s*destination/);
});

test("global motion is client-only, reduced-motion aware, and fully cleaned up", () => {
  assert.match(effects, /^"use client";/);
  assert.match(effects, /prefers-reduced-motion: no-preference/);
  assert.match(effects, /gsap\.matchMedia\(\)/);
  assert.match(effects, /mm\?\.revert\(\);/);
  assert.match(effects, /new MutationObserver\(schedule\)/);
  assert.match(effects, /document\.querySelector\("\[data-motion='page-end'\]"\)/);
  assert.match(effects, /typeof window === "undefined" \? useEffect : useLayoutEffect/);
  assert.match(effects, /aria: "auto"/);
  assert.match(effects, /drawSVG: 0/);
  assert.match(effects, /motionPath:/);
  assert.match(effects, /classList\.contains\("skip-link"\)/);
  assert.match(effects, /destination\.focus\(\{ preventScroll: true \}\)/);
  assert.match(effects, /onInterrupt: restore/);
  assert.match(effects, /classList\.add\("gsap-motion"\)/);
  assert.match(effects, /\[data-motion='stagger'\],\[data-motion-stagger\]/);
});

test("expressive effects remain decorative, reversible, and pointer-aware", () => {
  assert.match(effects, /scrambleText:/);
  assert.match(effects, /morphSVG:/);
  assert.match(effects, /physics2D:/);
  assert.match(effects, /physicsProps:/);
  assert.doesNotMatch(effects, /Draggable\.create/);
  assert.match(effects, /pointer: fine/);
  assert.match(effects, /event\.pointerType === "touch"/);
  assert.match(effects, /\[data-motion='marquee'\]/);
  assert.match(effects, /\[data-motion='progress-line'\]/);
  assert.match(effects, /\[data-motion-tilt\]/);
  assert.match(effects, /clearProps: "transform"/);
});

test("motion never reads secrets or mutates form fields", () => {
  for (const file of [motion, effects, art]) {
    assert.doesNotMatch(file, /process\.env\.(?!NODE_ENV)/);
    assert.doesNotMatch(file, /localStorage|sessionStorage/);
    assert.doesNotMatch(file, /\.value\s*=/);
  }
});

test("debug-only GSAP tooling is gated out of production", () => {
  assert.match(effects, /process\.env\.NODE_ENV !== "production"/);
  assert.match(effects, /params\.has\("gsap-debug"\)/);
  assert.match(effects, /params\.has\("motionpath"\)/);
  assert.match(effects, /GSDevTools\.create/);
  assert.match(effects, /MotionPathHelper\.create/);
});

test("decorative hero art is hidden from assistive technology", () => {
  assert.match(art, /aria-hidden="true"/);
  assert.match(art, /focusable="false"/);
  assert.match(art, /data-motion="hero-art"/);
  assert.match(art, /data-motion="morph"/);
  assert.match(art, /data-motion="paper"/);
  assert.doesNotMatch(art, /id="hero-morph-end"/);
  assert.doesNotMatch(art, /<title|<desc/);
});

test("home motion targets real server-rendered data, not invented numbers", () => {
  assert.match(layout, /<MotionEffects \/>/);
  assert.match(home, /data-motion="headline"/);
  assert.match(home, /data-motion="hero-section"/);
  assert.match(home, /data-motion="scramble"/);
  assert.match(home, /data-motion="split-section"/);
  assert.match(home, /data-motion-tilt/);
  assert.match(home, /data-motion="reveal"/);
  assert.match(home, /data-motion="stagger"/);
  assert.match(home, /data-motion="count"[^>]*>\{featuredServices\.length\}/);
  assert.match(home, /data-motion="count"[^>]*>\{services\.length\}/);
  assert.doesNotMatch(home, /stats\./);
  assert.doesNotMatch(home, /getPublicActivity|Pesanan terbaru/);
  assert.match(home, /href="#layanan"/);
  assert.match(home, /id="layanan"/);
});

test("homepage copy stays literal and leaves the old internal labels behind", () => {
  assert.doesNotMatch(home, /Ilustrasi layanan/);
  assert.doesNotMatch(home, /CREATIVE WITHOUT IDEA/);
  assert.doesNotMatch(home, /Mulai dari ceritamu/);
  assert.match(home, /Contoh layanan/);
  assert.match(home, /Butuh desain atau cetak\?/);
  assert.match(site, /DESAIN & CETAK TANPA RIBET/);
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
  assert.match(css, /\.marquee-strip__track[\s\S]*transform: none !important/);
});

test("service worker cache is bumped for the motion release", () => {
  assert.match(sw, /const CACHE = "intorma-v56";/);
  assert.doesNotMatch(sw, /intorma-v55/);
});
