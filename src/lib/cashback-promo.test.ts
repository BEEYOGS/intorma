import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSeasonalCashback, SEASONAL_PROMOS } from './cashback-promo.ts';

test('computeSeasonalCashback menerapkan syarat minimal order dan batas maksimal', () => {
  const cgm = SEASONAL_PROMOS[0];
  assert.equal(computeSeasonalCashback(100_000, cgm), 0);
  assert.equal(computeSeasonalCashback(500_000, cgm), 50_000);
  assert.equal(computeSeasonalCashback(2_000_000, cgm), 75_000);
});
