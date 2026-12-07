import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { comfortAttribute, isAgeChoice } from "../src/lib/comfort";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const layout = source("src/app/layout.tsx");
const gate = source("src/components/AgeGate.tsx");
const toggle = source("src/components/ComfortToggle.tsx");
const comfort = source("src/lib/comfort.ts");
const css = source("src/app/globals.css");
const topBar = source("src/components/TopBar.tsx");
const mobileNav = source("src/components/MobileNav.tsx");
const footer = source("src/components/Chrome.tsx");

test("only two explicit age choices are stored, never a birth date", () => {
  assert.equal(isAgeChoice("comfort"), true);
  assert.equal(isAgeChoice("standard"), true);
  assert.equal(isAgeChoice("40"), false);
  assert.equal(isAgeChoice(undefined), false);
  assert.equal(comfortAttribute("comfort"), "1");
  assert.equal(comfortAttribute("standard"), "0");
  assert.equal(comfortAttribute(undefined), "0");
  assert.doesNotMatch(comfort, /type="date"|birth_date|date_of_birth|\bdob\b/i);
  assert.match(comfort, /AGE_CHOICE_COOKIE = "intorma_age_choice"/);
  assert.match(comfort, /max-age=31536000; samesite=lax/);
  assert.match(comfort, /dataset\.ageGate = "done"/);
});

test("layout gates first visit from a server-read cookie", () => {
  assert.match(layout, /cookies\(\)\)\.get\(AGE_CHOICE_COOKIE\)/);
  assert.match(layout, /isAgeChoice\(storedChoice\)/);
  assert.match(layout, /data-comfort=\{comfortAttribute\(ageChoice\)\}/);
  assert.match(layout, /data-age-gate=\{ageChoice \? "done" : "pending"\}/);
  assert.match(layout, /ageChoice \? null : <AgeGate \/>/);
  assert.match(gate, /aria-modal="true"/);
  assert.match(gate, /Ya, 40 tahun ke atas/);
  assert.match(gate, /Belum, di bawah 40 tahun/);
  assert.doesNotMatch(gate, /type="date"|type="number"/);
});

test("comfort mode is reachable from header, menu, and footer", () => {
  assert.match(topBar, /<ComfortToggle compact/);
  assert.match(mobileNav, /<ComfortToggle className=\{rowClass\}/);
  assert.match(footer, /<ComfortToggle className="text-sm/);
  assert.match(toggle, /aria-pressed=\{comfort\}/);
  assert.match(toggle, /COMFORT_EVENT/);
  assert.match(toggle, /Teks besar/);
  assert.match(toggle, /Teks standar/);
});

test("comfort mode enlarges contrast and targets without new hues", () => {
  const start = css.indexOf('html[data-comfort="1"] {');
  const block = css.slice(start, css.indexOf("@media print", start));
  assert.ok(block.length > 0);
  assert.match(block, /--fs-base: 18px/);
  assert.match(block, /--fs-sm: 16px/);
  assert.match(block, /--text-2: #d4d4d8/);
  assert.match(block, /--bottom-bar-height: 64px/);
  assert.match(block, /min-height: 56px !important/);
  const hexes = [...new Set(block.match(/#[0-9a-f]{6}/gi) ?? [])].sort();
  assert.deepEqual(hexes, ["#52525b", "#b8b8c0", "#d4d4d8"]);
  assert.match(block, /--topbar-height: 64px/);
});

test("print output keeps the original scale even in comfort mode", () => {
  const print = css.slice(css.lastIndexOf("@media print"));
  assert.match(print, /html\[data-comfort="1"\]/);
  assert.match(print, /--fs-base: 16px/);
  assert.match(print, /--fs-xs: 12px/);
});
