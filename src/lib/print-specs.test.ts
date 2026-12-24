import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cmToPixels,
  computeBleedCanvas,
  estimatePaperWeightGrams,
  recommendedDpiByDistance,
} from './print-specs';

test('cmToPixels dan recommendedDpiByDistance menghitung akurat', () => {
  assert.equal(cmToPixels(2.54, 300), 300);
  assert.equal(cmToPixels(10, 300), 1181);
  assert.equal(cmToPixels(0, 300), 0);

  assert.equal(recommendedDpiByDistance(0.3), 300);
  assert.equal(recommendedDpiByDistance(1), 200);
  assert.equal(recommendedDpiByDistance(2.5), 150);
  assert.equal(recommendedDpiByDistance(5), 100);
  assert.equal(recommendedDpiByDistance(10), 72);
});

test('computeBleedCanvas dan estimatePaperWeightGrams akurat', () => {
  const canvas = computeBleedCanvas({ widthCm: 300, heightCm: 100, bleedCm: 5 });
  assert.deepEqual(canvas, {
    finalWidthCm: 300,
    finalHeightCm: 100,
    canvasWidthCm: 310,
    canvasHeightCm: 110,
  });

  // 1000 lembar A4 (21x29.7cm) HVS 80gsm ≈ 4990 gram
  const grams = estimatePaperWeightGrams({ widthCm: 21, heightCm: 29.7, gsm: 80, sheets: 1000 });
  assert.ok(grams >= 4980 && grams <= 5000, `berat di luar dugaan: ${grams}`);
});
