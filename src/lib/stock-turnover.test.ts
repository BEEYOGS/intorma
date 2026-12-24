import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateStockDaysLeft } from './stock-turnover.ts';

test('estimateStockDaysLeft memberi status KRITIS, SIAGA, dan AMAN', () => {
  assert.deepEqual(estimateStockDaysLeft(6, 2), { daysLeft: 3, alert: 'KRITIS' });
  assert.deepEqual(estimateStockDaysLeft(14, 2), { daysLeft: 7, alert: 'SIAGA' });
  assert.deepEqual(estimateStockDaysLeft(40, 2), { daysLeft: 20, alert: 'AMAN' });
});
