import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateMarginBands } from './margin-optimizer.ts';

test('simulateMarginBands menghasilkan 4 band harga naik berurutan', () => {
  const bands = simulateMarginBands(50000);
  assert.equal(bands.length, 4);
  assert.ok(bands[0].sellingPrice < bands[3].sellingPrice);
  assert.ok(bands[3].maxPromoDiscountPercent > bands[0].maxPromoDiscountPercent);
});
