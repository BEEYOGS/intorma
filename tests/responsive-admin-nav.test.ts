import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const adminBottomNav = source("src/components/AdminBottomNav.tsx");
const adminMenu = source("src/components/AdminMenu.tsx");
const adminShell = source("src/components/AdminShell.tsx");

test("admin bottom nav covers tablet small, desktop nav starts at md", () => {
  // Bottom nav must remain visible through 767px (md breakpoint is 768px).
  assert.match(adminBottomNav, /md:hidden/, "bottom nav harus md:hidden, bukan sm:hidden");
  assert.doesNotMatch(adminBottomNav, /\bsm:hidden\b/, "sm:hidden meninggalkan celah 640-767px");
  // Desktop menu only appears from md (768px) up.
  assert.match(adminMenu, /hidden md:block/, "desktop menu harus hidden md:block");
});

test("no navigation gap between 639 and 768 px (regression)", () => {
  // At 639px and 640px both should still show bottom nav (not hidden).
  // At 767px bottom nav still visible; at 768px desktop nav takes over.
  // We assert the classes that encode these breakpoints.
  assert.match(adminBottomNav, /md:hidden/);
  assert.match(adminMenu, /md:block/);
  // Shell must account for bottom-nav clearance.
  assert.match(adminShell, /bottom-bar-clearance|bottom-nav|pb-/);
});
