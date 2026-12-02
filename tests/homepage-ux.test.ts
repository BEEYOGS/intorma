import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const homepage = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");

test("homepage separates browsing the catalog from starting an order", () => {
  assert.match(homepage, /href="\/katalog"[\s\S]*?Jelajahi <span data-motion="count"[\s\S]*?Layanan/);
  assert.match(homepage, /href="\/order"[\s\S]*?<span>Mulai Pesan<\/span>/);
});

test("homepage highlights real capabilities instead of public operational counts", () => {
  assert.match(homepage, /layanan aktif/);
  assert.match(homepage, /Kalkulasi harga otomatis/);
  assert.match(homepage, /nota PDF/);
  assert.match(homepage, /Tiga jalur produksi terintegrasi/);
  assert.doesNotMatch(homepage, /getProductStats|stats\.(orders|menunggu|dikerjakan|selesi)/);
});

test("the order journey uses descriptive steps from the new UI", () => {
  assert.match(homepage, /title: "Pilih & atur spesifikasi"/);
  assert.match(homepage, /title: "Lihat total otomatis"/);
  assert.match(homepage, /title: "Bayar & konfirmasi"/);
  assert.match(homepage, /title: "Lacak & terima hasil"/);
});

test("homepage shows payment, verified reviews, and the app install banner", () => {
  assert.match(homepage, /Transfer bank, terverifikasi\./);
  assert.match(homepage, /Ulasan Klien Terverifikasi/);
  assert.match(homepage, /intorma-card/);
  assert.match(homepage, /Halaman Unduh App/);
});
