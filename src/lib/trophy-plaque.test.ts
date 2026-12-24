import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatePlaqueOrder } from './trophy-plaque.ts';

test('estimatePlaqueOrder menghitung plakat resin dengan box bludru', () => {
  const res = estimatePlaqueOrder({ material: 'resin_custom', qty: 20, withVelvetBox: true });
  assert.equal(res.totalPrice, res.unitPrice * 20);
  assert.ok(res.unitPrice < 255000);
});
