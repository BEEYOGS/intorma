import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCustomerLtv } from './customer-ltv.ts';

test('evaluateCustomerLtv mengklasifikasi VIP, Loyal, Baru, dan Pasif', () => {
  assert.equal(evaluateCustomerLtv({ orderCount: 12, totalSpent: 6_000_000, daysSinceLastOrder: 5 }).segment, 'VIP');
  assert.equal(evaluateCustomerLtv({ orderCount: 4, totalSpent: 800_000, daysSinceLastOrder: 10 }).segment, 'Loyal');
  assert.equal(evaluateCustomerLtv({ orderCount: 1, totalSpent: 100_000, daysSinceLastOrder: 2 }).segment, 'Baru');
  assert.equal(evaluateCustomerLtv({ orderCount: 5, totalSpent: 1_000_000, daysSinceLastOrder: 120 }).segment, 'Pasif');
});
