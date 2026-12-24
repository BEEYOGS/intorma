import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLoyalty } from './loyalty-points.ts';

test('evaluateLoyalty menentukan tier Silver dan sisa menuju Gold', () => {
  const res = evaluateLoyalty(1_500_000);
  assert.equal(res.tier, 'Silver');
  assert.equal(res.nextTier, 'Gold');
  assert.equal(res.remainingForNextTier, 1_500_000);
  assert.equal(res.pointsEarned, 180);
  assert.equal(res.redeemableRupiah, 18_000);
});

test('evaluateLoyalty Platinum memiliki progress 100%', () => {
  const res = evaluateLoyalty(12_000_000);
  assert.equal(res.tier, 'Platinum');
  assert.equal(res.nextTier, null);
  assert.equal(res.progressPercent, 100);
});
