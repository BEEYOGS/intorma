import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBulkDiscount } from './bulk-discount';

test('applyBulkDiscount memilih tier diskon grosir tertinggi yang memenuhi qty', () => {
  assert.equal(applyBulkDiscount(10000, 5).discountPercent, 0);
  assert.equal(applyBulkDiscount(10000, 25).discountPercent, 10);
  const bulk = applyBulkDiscount(10000, 100);
  assert.equal(bulk.discountPercent, 20);
  assert.equal(bulk.total, 800000);
  assert.equal(bulk.savings, 200000);
});
