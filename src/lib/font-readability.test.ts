import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendedBannerFontCm } from './font-readability.ts';

test('recommendedBannerFontCm menghitung tinggi huruf minimal & ideal', () => {
  const res = recommendedBannerFontCm(10);
  assert.equal(res.minHeadingCm, 25);
  assert.equal(res.idealHeadingCm, 45);
  assert.equal(res.minBodyCm, 15);
});
