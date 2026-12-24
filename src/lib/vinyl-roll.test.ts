import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRollInventory } from './vinyl-roll.ts';

test('checkRollInventory memicu needsReorder saat sisa roll menipis', () => {
  const res = checkRollInventory({ initialMeters: 50, usedMeters: 42, rollWidthMeters: 1.5, reorderThresholdMeters: 10 });
  assert.equal(res.remainingMeters, 8);
  assert.equal(res.remainingAreaM2, 12);
  assert.equal(res.needsReorder, true);
});
