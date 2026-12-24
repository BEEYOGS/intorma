import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateStudioBep } from './profit-target.ts';

test('calculateStudioBep menghitung BEP bulanan dan order harian', () => {
  const res = calculateStudioBep({
    monthlyFixedCost: 10_000_000,
    avgOrderValue: 200_000,
    grossMarginPercent: 50,
    workingDays: 25,
  });
  assert.equal(res.profitPerOrder, 100_000);
  assert.equal(res.bepOrdersMonthly, 100);
  assert.equal(res.bepRevenueMonthly, 20_000_000);
  assert.equal(res.ordersPerDayNeeded, 4);
});
