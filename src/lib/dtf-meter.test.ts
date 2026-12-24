import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateDtfMeter } from './dtf-meter.ts';

test('estimateDtfMeter menghitung panjang meter roll DTF dan jasa press', () => {
  const res = estimateDtfMeter({ designWidthCm: 28, designHeightCm: 35, qty: 10, withPressFee: true });
  assert.equal(res.perRow, 2);
  assert.equal(res.rows, 5);
  assert.ok(res.metersNeeded > 1.7);
  assert.equal(res.pressCost, 50000);
  assert.equal(res.totalCost, res.printCost + res.pressCost);
});
