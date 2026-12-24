import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateStickerSheet } from './sticker-sheet.ts';

test('calculateStickerSheet menghitung yield stiker 5×5 cm pada A3+', () => {
  const res = calculateStickerSheet({ itemWidthCm: 5, itemHeightCm: 5, qty: 100 });
  assert.ok(res.perSheet >= 40, `perSheet terlalu kecil: ${res.perSheet}`);
  assert.equal(res.sheetsNeeded, Math.ceil(100 / res.perSheet));
  assert.equal(res.totalProduced, res.sheetsNeeded * res.perSheet);
  assert.ok(res.wastePercent >= 0 && res.wastePercent <= 100);
});

test('calculateStickerSheet memilih rotasi terbaik bila lebih hemat', () => {
  const res = calculateStickerSheet({ itemWidthCm: 10, itemHeightCm: 4, qty: 50, gapCm: 0.2 });
  assert.ok(res.cols > 0 && res.rows > 0);
  assert.ok(res.estimatedCost > 0);
});
