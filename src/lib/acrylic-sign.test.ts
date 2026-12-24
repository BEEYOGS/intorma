import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateAcrylicSign } from './acrylic-sign.ts';

test('estimateAcrylicSign menghitung akrilik 3mm dengan LED dan pen iklan', () => {
  const res = estimateAcrylicSign({
    widthCm: 100,
    heightCm: 50,
    thicknessMm: 3,
    withLed: true,
    withStandoffs: true,
    qty: 2,
  });
  assert.equal(res.areaM2, 0.5);
  assert.equal(res.perimeterM, 3);
  assert.ok(res.ledMeters > 3);
  assert.ok(res.estimatedWatts > 0);
  assert.equal(res.standoffCount, 4);
  assert.equal(res.grandTotal, res.unitTotal * 2);
});

test('estimateAcrylicSign dua sisi menggandakan biaya akrilik', () => {
  const one = estimateAcrylicSign({ widthCm: 60, heightCm: 40, thicknessMm: 5 });
  const two = estimateAcrylicSign({ widthCm: 60, heightCm: 40, thicknessMm: 5, doubleSided: true });
  assert.equal(two.acrylicCost, one.acrylicCost * 2);
});
