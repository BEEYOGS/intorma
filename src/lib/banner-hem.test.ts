import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBannerCutSize } from './banner-hem.ts';

test('calculateBannerCutSize menambahkan lipatan tepi dan selongsong pipa', () => {
  const hem = calculateBannerCutSize({ finishWidthCm: 300, finishHeightCm: 100, hemCm: 4 });
  assert.equal(hem.cutWidthCm, 308);
  assert.equal(hem.cutHeightCm, 108);

  const pocket = calculateBannerCutSize({ finishWidthCm: 300, finishHeightCm: 100, hemCm: 4, polePocketTopBottom: true });
  assert.equal(pocket.cutHeightCm, 120);
});
