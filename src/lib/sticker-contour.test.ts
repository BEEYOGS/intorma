import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateStickerContour } from './sticker-contour.ts';

test('estimateStickerContour menghitung waktu menit dan biaya per lembar', () => {
  const res = estimateStickerContour({ qty: 120, sheets: 3, complexity: 'custom' });
  assert.equal(res.estimatedMinutes, 15);
  assert.equal(res.cuttingFee, 18000);
});
