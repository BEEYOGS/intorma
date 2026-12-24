import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCompactIdr, formatGrowthPercent } from './terbilang-short.ts';

test('formatCompactIdr memformat ribuan, jutaan, dan miliaran', () => {
  assert.equal(formatCompactIdr(25000), 'Rp25 rb');
  assert.equal(formatCompactIdr(1_500_000), 'Rp1.5 jt');
  assert.equal(formatCompactIdr(2_000_000_000), 'Rp2 M');
  assert.equal(formatGrowthPercent(150, 100), '+50%');
  assert.equal(formatGrowthPercent(80, 100), '-20%');
});
