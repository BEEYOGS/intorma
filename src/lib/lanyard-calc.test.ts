import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateLanyardBatch } from './lanyard-calc';

test('estimateLanyardBatch menghitung panjang pita, aksesoris, dan total biaya', () => {
  const res = estimateLanyardBatch({ qty: 50, lengthCm: 90, includeIdCard: true });
  assert.equal(res.ribbonMeters, 47.5);
  assert.equal(res.hooksNeeded, 50);
  assert.equal(res.cardsNeeded, 50);
  assert.equal(res.estimatedTotal, 900000);
});
