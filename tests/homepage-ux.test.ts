import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const homepage = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");

test("homepage separates browsing the catalog from starting an order", () => {
  assert.match(homepage, /href="\/katalog"[^>]*className="btn btn-ghost text-sm"[^>]*>\s*Semua layanan/);
  assert.match(homepage, /href="\/order"[^>]*className="btn btn-primary"[^>]*>\s*Mulai pesan/);
});

test("homepage highlights real capabilities instead of public operational counts", () => {
  assert.match(homepage, /<CountUp to=\{services\.length\} \/> layanan aktif/);
  assert.match(homepage, /Harga transparan/);
  assert.match(homepage, /Progres dapat dilacak/);
  assert.match(homepage, /Bantuan langsung/);
  assert.doesNotMatch(homepage, /getProductStats|stats\.(orders|menunggu|dikerjakan|selesi)/);
});

test("the order journey uses descriptive steps with matching icons", () => {
  assert.match(homepage, /title: "Pilih & atur".*icon: Palette/);
  assert.match(homepage, /title: "Lihat total".*icon: Calculator/);
  assert.match(homepage, /title: "Bayar & konfirmasi".*icon: CreditCard/);
  assert.match(homepage, /title: "Lacak & terima".*icon: Search/);
});
