import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRfmScore } from './rfm-engine.ts';

test('computeRfmScore memetakan CHAMPION, AT_RISK, dan HIBERNATING dengan benar', () => {
  assert.equal(computeRfmScore({ daysSinceLastOrder: 5, orderCount: 15, totalSpent: 12_000_000 }).segment, 'CHAMPION');
  assert.equal(computeRfmScore({ daysSinceLastOrder: 90, orderCount: 6, totalSpent: 2_000_000 }).segment, 'AT_RISK');
  assert.equal(computeRfmScore({ daysSinceLastOrder: 200, orderCount: 1, totalSpent: 150_000 }).segment, 'HIBERNATING');
});
