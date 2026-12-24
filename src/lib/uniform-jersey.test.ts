import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateJerseyOrder } from './uniform-jersey.ts';

test('estimateJerseyOrder menghitung setelan lengan panjang diskon tim', () => {
  const res = estimateJerseyOrder({ qty: 24, includePants: true, longSleeve: true });
  assert.equal(res.discountPercent, 12);
  assert.equal(res.totalPrice, res.unitPrice * 24);
});
