import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCustomerSegment } from './crm-segment.ts';

test('classifyCustomerSegment mengelompokkan VIP, Repeat, Berisiko, dan Baru', () => {
  assert.equal(classifyCustomerSegment({ ordersCount: 6, totalSpent: 500_000, daysSinceLastOrder: 10 }).segment, 'VIP');
  assert.equal(classifyCustomerSegment({ ordersCount: 2, totalSpent: 2_000_000, daysSinceLastOrder: 10 }).segment, 'VIP');
  assert.equal(classifyCustomerSegment({ ordersCount: 3, totalSpent: 300_000, daysSinceLastOrder: 120 }).segment, 'Berisiko');
  assert.equal(classifyCustomerSegment({ ordersCount: 2, totalSpent: 150_000, daysSinceLastOrder: 20 }).segment, 'Repeat');
  assert.equal(classifyCustomerSegment({ ordersCount: 1, totalSpent: 50_000, daysSinceLastOrder: 5 }).segment, 'Baru');
});
