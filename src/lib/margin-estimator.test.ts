import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateHppMargin } from './margin-estimator';

test('estimateHppMargin menghitung HPP, harga jual target, dan laba dengan akurat', () => {
  const res = estimateHppMargin({
    materialCostPerUnit: 12000,
    inkAndFinishingPerUnit: 3000,
    laborPerUnit: 5000,
    overheadTotal: 50000,
    qty: 10,
    targetMarginPercent: 50,
  });
  // variable = 20000 * 10 = 200000 + overhead 50000 = 250000 -> unit 25000
  assert.equal(res.totalHpp, 250000);
  assert.equal(res.unitHpp, 25000);
  assert.equal(res.suggestedUnitPrice, 50000);
  assert.equal(res.totalProfit, 250000);
  assert.equal(res.effectiveMarginPercent, 50);
});
