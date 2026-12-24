import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateFinishingCost } from './finishing-cost';

test('estimateFinishingCost menghitung mata ayam, laminasi, dan cutting', () => {
  const res = estimateFinishingCost({
    widthCm: 300,
    heightCm: 100,
    qty: 2,
    options: { mataAyam: true, laminasi: true },
  });
  assert.ok(res.total > 0);
  assert.equal(res.breakdown.length, 2);
});
