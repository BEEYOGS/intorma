import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateNeonFlex } from './neon-flex.ts';

test('estimateNeonFlex menghitung LED outdoor, akrilik backing, dan adaptor 12V', () => {
  const res = estimateNeonFlex({ ledMeters: 5, backingWidthCm: 100, backingHeightCm: 40, outdoor: true });
  assert.ok(res.adapterWatts >= 60);
  assert.equal(res.totalPrice, res.ledCost + res.acrylicCost + res.adapterCost);
});
