import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBooklet } from './booklet-calc.ts';

test('calculateBooklet membulatkan halaman saddle-stitch ke kelipatan 4', () => {
  const res = calculateBooklet({ pages: 18, qty: 10, paperGsm: 120, binding: 'saddle_stitch' });
  assert.equal(res.normalizedPages, 20);
  assert.equal(res.blankPagesAdded, 2);
  assert.equal(res.sheetsPerBook, 10);
  assert.equal(res.totalSheets, 100);
});

test('calculateBooklet menghitung spine dan berat untuk perfect bind', () => {
  const res = calculateBooklet({ pages: 100, qty: 20, paperGsm: 80, binding: 'perfect_bind' });
  assert.equal(res.normalizedPages, 100);
  assert.ok(res.spineWidthMm > 5);
  assert.ok(res.totalWeightKg > 1);
});
