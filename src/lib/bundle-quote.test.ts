import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWaQuoteText } from './bundle-quote.ts';

test('buildWaQuoteText menyusun daftar item, total, dan info rekening BCA', () => {
  const text = buildWaQuoteText({
    customerName: 'Andi',
    items: [
      { name: 'Spanduk 300x100', qty: 2, subtotal: 120000 },
      { name: 'Stiker A3+', qty: 3, subtotal: 45000 },
    ],
  });
  assert.match(text, /Halo Andi/);
  assert.match(text, /8171 7002 13/);
  assert.match(text, /165\.000/);
});
