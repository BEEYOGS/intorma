import assert from "node:assert/strict";
import test from "node:test";
import { strictReportOnlyCsp } from "../src/lib/csp";

test("CSP kandidat memakai nonce dan tidak mengizinkan inline bebas", () => {
  const csp = strictReportOnlyCsp("YWJjZGVmZ2hpamtsbW5vcA==");
  const scriptSrc = csp.split(";").find((part) => part.trim().startsWith("script-src")) ?? "";
  assert.match(scriptSrc, /'nonce-YWJjZGVmZ2hpamtsbW5vcA=='/);
  assert.doesNotMatch(scriptSrc, /'unsafe-inline'/);
  assert.match(csp, /upgrade-insecure-requests/);
});

test("nonce rusak ditolak supaya tidak ada header yang boleh ditebak", () => {
  assert.throws(() => strictReportOnlyCsp("short"));
  assert.throws(() => strictReportOnlyCsp("bad nonce with spaces"));
  assert.doesNotThrow(() => strictReportOnlyCsp("abc123DEF456+/=_-"));
});
