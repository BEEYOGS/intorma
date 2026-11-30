import assert from "node:assert/strict";
import test from "node:test";
import { resolveSiteUrl } from "../src/lib/site";

test("canonical URL dipakai bila environment kosong", () => {
  assert.equal(resolveSiteUrl(), "https://in-torma.vercel.app");
  assert.equal(resolveSiteUrl("   "), "https://in-torma.vercel.app");
});

test("alias lama dan namespace Vercel yang dipesan tidak dipakai", () => {
  assert.equal(resolveSiteUrl("https://intorma-psi.vercel.app"), "https://in-torma.vercel.app");
  assert.equal(resolveSiteUrl("https://in.torma.vercel.app"), "https://in-torma.vercel.app");
  assert.equal(resolveSiteUrl("https://in.torma.vercel.app/"), "https://in-torma.vercel.app");
});

test("environment kustom yang valid tetap dihormati", () => {
  assert.equal(resolveSiteUrl("https://contoh.example.com/"), "https://contoh.example.com");
});
