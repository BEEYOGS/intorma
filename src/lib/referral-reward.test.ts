import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateReferralReward } from './referral-reward.ts';

test('calculateReferralReward menerapkan minimum order dan plafon bonus', () => {
  assert.equal(calculateReferralReward(50_000).eligible, false);
  const ok = calculateReferralReward(400_000);
  assert.equal(ok.eligible, true);
  assert.equal(ok.referrerBonus, 20_000);
  assert.equal(ok.friendDiscount, 20_000);
  const capped = calculateReferralReward(2_000_000);
  assert.equal(capped.referrerBonus, 50_000);
  assert.equal(capped.friendDiscount, 35_000);
});
