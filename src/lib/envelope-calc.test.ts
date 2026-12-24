import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateEnvelopeOrder } from './envelope-calc.ts';

test('estimateEnvelopeOrder menghitung jumlah pcs dan diskon volume', () => {
  const res = estimateEnvelopeOrder({ size: 'kabinet', boxes: 10, withWindowOrSeal: true });
  assert.equal(res.totalPcs, 1000);
  assert.equal(res.discountPercent, 12);
  assert.equal(res.totalPrice, res.pricePerBox * 10);
});
