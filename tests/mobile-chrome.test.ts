import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const storefrontNav = readFileSync(new URL("../src/components/StorefrontBottomNav.tsx", import.meta.url), "utf8");
const adminNav = readFileSync(new URL("../src/components/AdminBottomNav.tsx", import.meta.url), "utf8");
const offline = readFileSync(new URL("../public/offline.html", import.meta.url), "utf8");

test("page fade does not leave a transform that traps fixed chrome", () => {
  const block = /@keyframes page-in\s*{([^}]*)}/.exec(css)?.[1];
  assert.ok(block, "page-in keyframes should exist");
  assert.doesNotMatch(block, /transform\s*:/);
  assert.match(css, /tanpa transform/);
});

test("both bottom navs stay fixed, respect safe area, and are hideable in print", () => {
  for (const [name, source] of [
    ["storefront", storefrontNav],
    ["admin", adminNav],
  ] as const) {
    assert.match(source, new RegExp(`${name}-bottom-nav fixed inset-x-0 bottom-0`));
    assert.match(source, /pb-\[env\(safe-area-inset-bottom,0px\)\]/);
    assert.match(css, new RegExp(`\\.${name}-bottom-nav`));
  }
});

test("WebKit controls share the app palette", () => {
  assert.match(css, /-webkit-tap-highlight-color:\s*transparent/);
  assert.match(css, /::-webkit-scrollbar-thumb/);
  assert.match(css, /input:-webkit-autofill/);
  assert.match(css, /-webkit-search-cancel-button/);
  assert.match(css, /-webkit-calendar-picker-indicator/);
  assert.match(css, /select\.field,\s*select\.input\s*\{[^}]*-webkit-appearance:\s*none;[^}]*appearance:\s*none;/);
  assert.match(css, /select\.field,\s*select\.input\s*\{[^}]*cursor:\s*pointer;/);
  assert.match(css, /select\.field:disabled,\s*select\.input:disabled\s*\{[^}]*cursor:\s*not-allowed;/);
  assert.match(css, /select\.field option,[\s\S]*?background-color:\s*var\(--panel\)/);
});

test("offline shell uses the same dark palette and sharp corner", () => {
  assert.match(offline, /--bg:\s*#09090b/);
  assert.match(offline, /--radius-sharp:\s*8px 8px 8px 0/);
  assert.match(offline, /-webkit-tap-highlight-color:\s*transparent/);
});
