import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRushSurcharge, PRIORITY_OPTIONS } from './rush-surcharge.ts';

test('PRIORITY_OPTIONS menyediakan 4 tingkat SLA', () => {
  assert.equal(PRIORITY_OPTIONS.length, 4);
});

test('calculateRushSurcharge tanpa biaya tambahan untuk reguler', () => {
  const res = calculateRushSurcharge(100000, 'reguler');
  assert.equal(res.surcharge, 0);
  assert.equal(res.totalWithRush, 100000);
});

test('calculateRushSurcharge menerapkan minimum fee untuk order kecil', () => {
  const res = calculateRushSurcharge(20000, 'kilat_sameday');
  assert.equal(res.surcharge, 30000);
  assert.equal(res.totalWithRush, 50000);
});

test('calculateRushSurcharge memakai persentase bila melebihi minimum fee', () => {
  const res = calculateRushSurcharge(200000, 'ekspres_24h');
  assert.equal(res.surcharge, 50000);
  assert.equal(res.totalWithRush, 250000);
});
