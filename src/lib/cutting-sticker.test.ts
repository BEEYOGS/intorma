import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateCuttingSticker } from './cutting-sticker.ts';

test('estimateCuttingSticker menghitung meter roll dan biaya masking/weeding', () => {
  const res = estimateCuttingSticker({
    widthCm: 15,
    heightCm: 10,
    qty: 20,
    material: 'oracal',
    rollWidthCm: 60,
    withMasking: true,
    withWeeding: true,
  });
  assert.ok(res.rollMetersUsed > 0);
  assert.ok(res.maskingCost > 0);
  assert.ok(res.weedingCost > 0);
  assert.equal(res.totalCost, res.materialCost + res.maskingCost + res.weedingCost);
});
