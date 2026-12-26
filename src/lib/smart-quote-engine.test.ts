import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSmartQuote } from './smart-quote-engine.ts';

test('computeSmartQuote menjalankan seluruh pipeline harga secara konsisten', () => {
  const res = computeSmartQuote({
    unitPrice: 30000,
    qty: 20,
    widthCm: 100,
    heightCm: 100,
    finishing: { mataAyam: true },
    priority: 'ekspres_24h',
    promo: { code: 'HEMAT', kind: 'percent', value: 10, minOrder: 200000, maxDiscount: 50000 },
    includePpn: true,
    ppnRatePercent: 11,
    applyPph23: false,
    dpPercent: 50,
  });
  assert.equal(res.bulkDiscountPercent, 10);
  assert.ok(res.bulkSavings > 0);
  assert.ok(res.finishingTotal > 0);
  assert.ok(res.rushSurcharge > 0);
  assert.equal(res.promoDiscount, 50000);
  assert.ok(res.ppnAmount > 0);
  assert.equal(res.dpAmount + res.remainingAmount, res.grandTotal);
});
