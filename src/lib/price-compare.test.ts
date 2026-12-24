import test from 'node:test';
import assert from 'node:assert/strict';
import { PRINT_MEDIA_SPECS } from './price-compare.ts';

test('PRINT_MEDIA_SPECS memuat 5 bahan populer terurut dari ekonomis ke premium', () => {
  assert.equal(PRINT_MEDIA_SPECS.length, 5);
  assert.ok(PRINT_MEDIA_SPECS[0].pricePerM2 < PRINT_MEDIA_SPECS[4].pricePerM2);
});
