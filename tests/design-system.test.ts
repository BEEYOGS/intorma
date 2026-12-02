import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { STATUS_META } from "../src/lib/status";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

const css = source("src/app/globals.css");
const tailwind = source("tailwind.config.ts");
const layout = source("src/app/layout.tsx");

test("DM Sans / Plus Jakarta Sans / JetBrains Mono is the ported type stack", () => {
  assert.match(css, /--font-sans: var\(--font-dm-sans\)/);
  assert.match(css, /--font-display: var\(--font-jakarta\)/);
  assert.match(css, /--font-mono: var\(--font-jetbrains\)/);
  assert.match(tailwind, /sans: \["DM Sans"/);
  assert.match(tailwind, /display: \["Plus Jakarta Sans"/);
  assert.match(tailwind, /mono: \["JetBrains Mono"/);
  assert.doesNotMatch(layout, /instrument-sans-latin/);
  assert.match(layout, /fontSerifItalic\.variable/);
  // Font harus lewat next/font agar lolos CSP tanpa membuka Google Fonts.
  assert.match(layout, /from "next\/font\/google"/);
  assert.doesNotMatch(layout, /fonts\.googleapis\.com/);
});

test("one type ladder replaces ad-hoc pixel sizes", () => {
  for (const token of ["2xs", "xs", "sm", "base", "lg", "xl", "2xl", "3xl"]) {
    const defined = /^\d/.test(token)
      ? tailwind.includes(`"${token}":`)
      : tailwind.includes(`${token}:`);
    assert.ok(defined, `missing fontSize token ${token}`);
  }
  for (const px of [11, 12, 14, 16, 18, 20, 24, 30]) {
    assert.match(css, new RegExp(`--fs-(${px === 11 ? "2xs" : px === 12 ? "xs" : px === 14 ? "sm" : px === 16 ? "base" : px === 18 ? "lg" : px === 20 ? "xl" : px === 24 ? "2xl" : "3xl"}): ${px}px`));
  }
  for (const file of tsFiles(fileURLToPath(new URL("../src", import.meta.url)))) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /text-\[\d+(?:\.\d+)?(?:px|rem)\]/, `ad-hoc font size in ${file}`);
  }
});

test("status colors are semantic and print-safe", () => {
  assert.equal(STATUS_META.menunggu.color, "#f59e0b");
  assert.equal(STATUS_META.dikerjakan.color, "#3291ff");
  assert.equal(STATUS_META.revisi.color, "#a78bfa");
  assert.equal(STATUS_META.selesai.color, "#22c55e");
  assert.equal(STATUS_META.batal.color, "#ef4444");
  assert.equal(STATUS_META.menunggu.printColor, "#92400e");
  assert.equal(STATUS_META.selesai.printColor, "#15803d");
  assert.match(source("DESIGN.md"), /menunggu=amber/);
});
