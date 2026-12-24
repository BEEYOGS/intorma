import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateNameCard } from './namecard-calc.ts';

test('estimateNameCard menghitung box, dua sisi, laminasi, dan rounded', () => {
  const res = estimateNameCard({ boxes: 5, doubleSided: true, withLamination: true, roundedCorner: true });
  assert.equal(res.totalPcs, 500);
  assert.equal(res.totalPrice, res.pricePerBox * 5);
  assert.ok(res.pricePerBox > 50000);
});
