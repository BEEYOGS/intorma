import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeImposition } from './imposition-optimizer.ts';

test('optimizeImposition merekomendasikan bahan dengan total biaya termurah', () => {
  const res = optimizeImposition({ itemWidthCm: 10, itemHeightCm: 14.8, qty: 200 });
  assert.equal(res.options.length, 3);
  const minCost = Math.min(...res.options.map((o) => o.totalCost));
  assert.equal(res.recommended.totalCost, minCost);
});
