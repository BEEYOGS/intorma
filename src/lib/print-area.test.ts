import test from 'node:test';
import assert from 'node:assert/strict';
import { sumPrintAreas } from './print-area.ts';

test('sumPrintAreas menerapkan batas minimal 1 m² per item kecil', () => {
  const res = sumPrintAreas([
    { widthCm: 50, heightCm: 50, qty: 2 },
    { widthCm: 300, heightCm: 100, qty: 1 },
  ], 1);
  assert.equal(res.totalActualM2, 3.5);
  assert.equal(res.totalBillableM2, 5);
});
