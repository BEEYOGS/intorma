import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateInkCost } from './ink-cost';

test('estimateInkCost menghitung konsumsi mL dan biaya tinta dengan benar', () => {
  const res = estimateInkCost({ areaM2: 3, coveragePercent: 100, mlPerM2AtFull: 18, costPerMl: 350 });
  assert.equal(res.mlUsed, 54);
  assert.equal(res.totalCost, 18900);
});
