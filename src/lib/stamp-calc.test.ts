import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateStampCost } from './stamp-calc.ts';

test('estimateStampCost menghitung biaya tambahan warna pada stempel flash', () => {
  const one = estimateStampCost({ widthMm: 45, heightMm: 20, type: 'flash', colors: 1 });
  const two = estimateStampCost({ widthMm: 45, heightMm: 20, type: 'flash', colors: 2, qty: 2 });
  assert.equal(one.unitPrice, 85000);
  assert.equal(two.unitPrice, 105000);
  assert.equal(two.totalPrice, 210000);
});

test('estimateStampCost stempel kayu tidak menambah biaya multi-warna', () => {
  const res = estimateStampCost({ widthMm: 60, heightMm: 30, type: 'kayu', colors: 3 });
  assert.equal(res.unitPrice, 65000);
  assert.match(res.sizeTier, /Jumbo/);
});
