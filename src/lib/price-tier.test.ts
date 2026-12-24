import test from 'node:test';
import assert from 'node:assert/strict';
import { roundPrettyPrice } from './price-tier.ts';

test('roundPrettyPrice membulatkan ke kelipatan 500, 1000, atau 5000 ke atas', () => {
  assert.equal(roundPrettyPrice(12100, 500), 12500);
  assert.equal(roundPrettyPrice(12100, 1000), 13000);
  assert.equal(roundPrettyPrice(12100, 5000), 15000);
  assert.equal(roundPrettyPrice(0, 1000), 0);
});
