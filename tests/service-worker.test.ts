import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/**
 * Service worker tidak bisa di-import langsung (bukan modul Node), jadi helper
 * murni `notificationTarget` diekstrak dari sumbernya lalu dijalankan di dalam
 * konteks `self` tiruan. Ini menguji perilaku sebenarnya, bukan sekadar regex.
 */

const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

function loadTarget(origin = "https://in-torma.vercel.app"): (raw: unknown) => string {
  const start = source.indexOf("const NOTIFICATION_PATHS");
  const end = source.indexOf('self.addEventListener("push"');
  assert.ok(start > -1 && end > start, "helper notificationTarget tidak ditemukan di sw.js");
  const body = source.slice(start, end);
  const factory = new Function("origin", `${body}\nreturn notificationTarget;`);
  (globalThis as Record<string, unknown>).self = { location: { origin } };
  return factory(origin) as (raw: unknown) => string;
}

test("service worker: klik notifikasi hanya membuka path internal yang dikenal", () => {
  const target = loadTarget();
  const allowed: Array<[unknown, string]> = [
    ["/akun/notifikasi", "/akun/notifikasi"],
    ["/akun/pesan/12", "/akun/pesan/12"],
    ["/admin", "/admin"],
    ["/admin/pesan/3", "/admin/pesan/3"],
    ["/portal", "/portal"],
    ["/lacak/INT-1", "/lacak/INT-1"],
    ["/akun/pesan/1?x=1#c", "/akun/pesan/1?x=1#c"],
  ];
  for (const [input, expected] of allowed) {
    assert.equal(target(input), expected, `${String(input)} harus diizinkan`);
  }

  const rejected: unknown[] = [
    "https://evil.test/akun",
    "//evil.test/akun",
    "/\\evil.test",
    "/administrator",
    "/akunX",
    "/random",
    "",
    undefined,
    null,
    42,
  ];
  for (const input of rejected) {
    assert.equal(target(input), "/", `${String(input)} harus jatuh ke beranda`);
  }
});

test("service worker: tujuan tak dikenal tidak pernah jatuh ke panel admin", () => {
  const target = loadTarget();
  // Pelanggan tanpa akses admin tidak boleh diarahkan ke /admin.
  assert.equal(target("https://evil.test"), "/");
  assert.notEqual(target("https://evil.test"), "/admin");
});

test("service worker: versi cache dinaikkan agar perubahan UI tersaji", () => {
  const match = source.match(/const CACHE = "intorma-v(\d+)"/);
  assert.ok(match, "CACHE harus memakai format intorma-v<N>");
  assert.ok(Number(match[1]) >= 67, "perubahan UI wajib menaikkan versi cache");
});

test("service worker: payload push dipotong agar tidak membanjiri layar kunci", () => {
  assert.match(source, /payload\.title\.slice\(0, 80\)/);
  assert.match(source, /payload\.body\.slice\(0, 180\)/);
  assert.match(source, /data: \{ url: notificationTarget\(payload\.url\) \}/);
});
