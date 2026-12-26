import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCashflowRunway } from './cashflow-runway.ts';

test('computeCashflowRunway menghitung runway positif dan arus kas surplus', () => {
  assert.equal(computeCashflowRunway({ cashReserve: 20_000_000, monthlyBurn: 12_000_000, expectedMonthlyRevenue: 15_000_000 }).status, 'AMAN');
  const tight = computeCashflowRunway({ cashReserve: 10_000_000, monthlyBurn: 15_000_000, expectedMonthlyRevenue: 10_000_000 });
  assert.equal(tight.runwayMonths, 2);
  assert.equal(tight.status, 'KRITIS');
});
