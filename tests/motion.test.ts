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

test("GSAP dependency is pinned to the public release", () => {
  const manifest = JSON.parse(pkg) as { dependencies: Record<string, string> };
  assert.equal(manifest.dependencies.gsap, "^3.15.1");
});

test("only purposeful GSAP plugins are registered once", () => {
  for (const plugin of ["ScrollTrigger", "ScrollToPlugin", "DrawSVGPlugin", "SplitText", "CustomEase"]) {
    assert.match(motion, new RegExp(`\\b${plugin}\\b`), `missing plugin ${plugin}`);
  }
  for (const removed of ["MorphSVGPlugin", "MotionPathPlugin", "Draggable", "InertiaPlugin", "Observer", "ScrambleTextPlugin", "Physics2DPlugin", "PhysicsPropsPlugin", "GSDevTools", "ScrollSmoother"]) {
    assert.doesNotMatch(motion, new RegExp(`\\b${removed}\\b`), `unexpected plugin ${removed}`);
  }
  assert.match(motion, /if \(registered \|\| typeof window === "undefined"\) return;/);
  assert.match(motion, /gsap\.registerPlugin\(/);
});

test("smooth scroll stays native; GSAP only animates anchors", () => {
  assert.match(effects, /scrollTo: \s*\{\s*y: destination/);
  assert.doesNotMatch(effects, /ScrollSmoother/);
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
  assert.match(effects, /classList\.contains\("skip-link"\)/);
  assert.match(effects, /destination\.focus\(\{ preventScroll: true \}\)/);
  assert.match(effects, /onInterrupt: restore/);
  assert.match(effects, /classList\.add\("gsap-motion"\)/);
  assert.match(effects, /\[data-motion='stagger'\],\[data-motion-stagger\]/);
});

test("motion stays purposeful and avoids decorative loops", () => {
  assert.doesNotMatch(effects, /scrambleText:/);
  assert.doesNotMatch(effects, /morphSVG/);
  assert.doesNotMatch(effects, /physics2D:/);
  assert.doesNotMatch(effects, /physicsProps:/);
  assert.doesNotMatch(effects, /Draggable\.create/);
  assert.doesNotMatch(effects, /\[data-motion='marquee'\]/);
  assert.doesNotMatch(effects, /\[data-motion='progress-line'\]/);
  assert.doesNotMatch(effects, /\[data-motion-tilt\]/);
  assert.doesNotMatch(effects, /\[data-motion='magnetic'\]/);
  assert.doesNotMatch(effects, /\[data-motion='parallax'\]/);
  assert.match(effects, /gsap\.timeline/);
  assert.match(effects, /ScrollTrigger\.refresh\(\)/);
});

test("motion never reads secrets or mutates form fields", () => {
  for (const file of [motion, effects, art]) {
    assert.doesNotMatch(file, /process\.env\.(?!NODE_ENV)/);
    assert.doesNotMatch(file, /localStorage|sessionStorage/);
    assert.doesNotMatch(file, /\.value\s*=/);
  }
});

test("debug-only tooling is not shipped", () => {
  assert.doesNotMatch(effects, /GSDevTools/);
  assert.doesNotMatch(effects, /MotionPathHelper/);
});

test("decorative hero art is hidden from assistive technology", () => {
  assert.match(art, /aria-hidden="true"/);
  assert.match(art, /focusable="false"/);
  assert.match(art, /data-motion="hero-art"/);
  assert.match(art, /data-motion="draw"/);
  assert.doesNotMatch(art, /data-motion="morph"/);
  assert.doesNotMatch(art, /<title|<desc/);
});

test("home motion targets real server-rendered data, not invented numbers", () => {
  assert.match(layout, /<MotionEffects \/>/);
  assert.match(layout, /data-motion="page-end"/);
  assert.match(home, /data-motion="headline"/);
  assert.match(home, /data-motion="hero-section"/);
  assert.match(home, /data-motion="split-section"/);
  assert.match(home, /data-motion="reveal"/);
  assert.match(home, /data-motion="stagger"/);
  assert.match(home, /data-motion="count"[^>]*>\{featuredServices\.length\}/);
  assert.match(home, /data-motion="count"[^>]*>\{services\.length\}/);
  assert.doesNotMatch(home, /stats\./);
  assert.doesNotMatch(home, /getPublicActivity|Pesanan terbaru/);
  assert.doesNotMatch(home, /data-motion="scramble"/);
  assert.doesNotMatch(home, /data-motion="parallax"/);
  assert.doesNotMatch(home, /data-motion-tilt/);
  assert.doesNotMatch(home, /data-motion="magnetic"/);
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
});

test("service worker cache is bumped for the motion release", () => {
  // Versi cache wajib dinaikkan setiap rilis UI, tanpa mengunci ke satu nomor:
  // nilai persisnya diperiksa oleh tests/service-worker.test.ts.
  assert.match(sw, /const CACHE = "intorma-v\d+";/);
  assert.doesNotMatch(sw, /intorma-v64/);
  const current = Number(sw.match(/const CACHE = "intorma-v(\d+)"/)?.[1] ?? 0);
  assert.ok(current >= 67, "rilis ini menaikkan cache ke intorma-v67");
});