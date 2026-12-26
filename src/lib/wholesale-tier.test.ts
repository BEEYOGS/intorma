import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBulkDiscount } from './wholesale-tier.ts';

test('computeBulkDiscount menghitung tier diskon grosir dengan tepat', () => {
  const single = computeBulkDiscount(10_000, 3);
  assert.equal(single.discountPercent, 0);
  assert.equal(single.net, 30_000);

  const corp = computeBulkDiscount(10_000, 50);
  assert.equal(corp.tierLabel, 'Korporat');
  assert.equal(corp.discountPercent, 12);
  assert.equal(corp.net, 440_000);

  const reseller = computeBulkDiscount(10_000, 100);
  assert.equal(reseller.discountPercent, 18);
  assert.equal(reseller.effectiveUnitPrice, 8_200);
});
