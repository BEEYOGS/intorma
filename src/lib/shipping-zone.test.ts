import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateShippingQuote } from './shipping-zone';

test('estimateShippingQuote menghitung tarif ambil sendiri, lokal, dan berat tambahan', () => {
  assert.equal(estimateShippingQuote('pickup', 5000).totalFee, 0);
  assert.equal(estimateShippingQuote('singkawang_pusat', 800).totalFee, 10000);
  assert.equal(estimateShippingQuote('pontianak', 2500).totalFee, 22000 + 2 * 8000);
});
