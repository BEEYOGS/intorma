import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendRollMedia } from './roll-optimizer';

test('recommendRollMedia memilih lebar roll paling hemat bahan', () => {
  const rec = recommendRollMedia({ widthCm: 300, heightCm: 100, qty: 2 });
  assert.ok(rec);
  assert.equal(rec.rollWidthM, 1.0);
  assert.equal(rec.linearMeters, 6);
  assert.equal(rec.wastePercent, 0);
});
