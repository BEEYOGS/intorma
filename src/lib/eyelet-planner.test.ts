import test from 'node:test';
import assert from 'node:assert/strict';
import { planBannerEyelets } from './eyelet-planner';

test('planBannerEyelets menghitung mata ayam simetris atas, bawah, dan sisi', () => {
  const res = planBannerEyelets({ widthCm: 300, heightCm: 100, maxSpacingCm: 80 });
  assert.equal(res.topCount, 5);
  assert.equal(res.bottomCount, 5);
  assert.equal(res.sideCountEach, 1);
  assert.equal(res.totalEyelets, 12);
  assert.equal(res.spacingHorizontalCm, 75);
});
