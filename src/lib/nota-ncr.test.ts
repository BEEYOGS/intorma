import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateNcrBooks } from './nota-ncr.ts';

test('estimateNcrBooks menghitung nota 3 ply 1/2 F4 dengan numerator', () => {
  const res = estimateNcrBooks({ size: 'half_f4', ply: 3, books: 50, withNumerator: true });
  assert.equal(res.discountPercent, 15);
  assert.equal(res.totalPrice, res.pricePerBook * 50);
});
