import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCustomerLoyalty } from './loyalty';

test('evaluateCustomerLoyalty mengembalikan tier, poin, dan saran diskon yang benar', () => {
  assert.equal(evaluateCustomerLoyalty(500_000, 1).tier, 'BRONZE');
  assert.equal(evaluateCustomerLoyalty(1_500_000, 3).tier, 'SILVER');
  assert.equal(evaluateCustomerLoyalty(4_000_000, 8).tier, 'GOLD');
  const plat = evaluateCustomerLoyalty(12_000_000, 20);
  assert.equal(plat.tier, 'PLATINUM');
  assert.equal(plat.suggestedDiscountPercent, 10);
  assert.equal(plat.nextTierSpend, null);
});
