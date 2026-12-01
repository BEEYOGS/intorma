import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { strictReportOnlyCsp } from "../src/lib/csp";

const jsonLdSource = readFileSync(new URL("../src/components/JsonLd.tsx", import.meta.url), "utf8");

test("CSP kandidat memakai nonce dan tidak mengizinkan inline bebas", () => {
  const csp = strictReportOnlyCsp("YWJjZGVmZ2hpamtsbW5vcA==");
  const scriptSrc = csp.split(";").find((part) => part.trim().startsWith("script-src")) ?? "";
  assert.match(scriptSrc, /'nonce-YWJjZGVmZ2hpamtsbW5vcA=='/);
  assert.doesNotMatch(scriptSrc, /'unsafe-inline'/);
  assert.doesNotMatch(csp, /upgrade-insecure-requests/);
});

test("nonce rusak ditolak supaya tidak ada header yang boleh ditebak", () => {
  assert.throws(() => strictReportOnlyCsp("short"));
  assert.throws(() => strictReportOnlyCsp("bad nonce with spaces"));
  assert.doesNotThrow(() => strictReportOnlyCsp("abc123DEF456+/=_-"));
});

test("nonce JSON-LD tetap dipertahankan tanpa hydration mismatch browser", () => {
  assert.match(jsonLdSource, /suppressHydrationWarning/);
  assert.match(jsonLdSource, /nonce={nonce}/);
});
