import assert from "node:assert/strict";
import test from "node:test";
import { calculatePromoDiscount, normalizePromoCode, promoUnavailableReason } from "../src/lib/promo";

test("diskon persen dibulatkan dan dibatasi max_discount", () => {
  assert.equal(
    calculatePromoDiscount({ type: "percent", value: 12.5, max_discount: 40000 }, 350000),
    40000,
  );
  assert.equal(calculatePromoDiscount({ type: "percent", value: 12.5 }, 350000), 43750);
  assert.equal(calculatePromoDiscount({ type: "percent", value: 100 }, 12345), 12345);
});

test("diskon tetap dan nilai numeric dari database dibaca sebagai angka", () => {
  assert.equal(calculatePromoDiscount({ type: "fixed", value: "25000" }, 100000), 25000);
  assert.equal(calculatePromoDiscount({ type: "fixed", value: 999999 }, 50000), 50000);
  assert.equal(calculatePromoDiscount({ type: "fixed", value: -10 }, 50000), 0);
});

test("nilai rusak dan subtotal tidak valid gagal tertutup", () => {
  assert.equal(calculatePromoDiscount({ type: "percent", value: "abc" }, 100000), 0);
  assert.equal(calculatePromoDiscount({ type: "fixed", value: Number.NaN }, 100000), 0);
  assert.equal(calculatePromoDiscount({ type: "percent", value: 50 }, Number.NaN), 0);
  assert.equal(calculatePromoDiscount({ type: "percent", value: 50, max_discount: 0 }, 100000), 0);
  assert.equal(calculatePromoDiscount(null, 100000), 0);
});

test("eligibility promo menolak nonaktif, expired, kuota habis, dan di bawah minimum", () => {
  const now = new Date("2026-11-29T00:00:00Z");
  assert.equal(promoUnavailableReason(null, 100000, now), "Kode promo tidak ditemukan.");
  assert.equal(
    promoUnavailableReason({ active: false }, 100000, now),
    "Kode promo tidak aktif.",
  );
  assert.equal(
    promoUnavailableReason({ active: true, expires_at: "2026-11-28T00:00:00Z" }, 100000, now),
    "Kode promo sudah kedaluwarsa.",
  );
  assert.equal(
    promoUnavailableReason({ active: true, used_count: 5, usage_limit: 5 }, 100000, now),
    "Kuota kode promo habis.",
  );
  assert.match(
    promoUnavailableReason({ active: true, min_order: 150000 }, 100000, now) ?? "",
    /Minimal pesanan/,
  );
  assert.equal(promoUnavailableReason({ active: true, min_order: 50000 }, 100000, now), null);
});

test("kode promo dinormalisasi tanpa mengubah aturan huruf/angka", () => {
  assert.equal(normalizePromoCode("  Diskon-2026 "), "DISKON-2026");
  assert.equal(normalizePromoCode(null), "");
});
