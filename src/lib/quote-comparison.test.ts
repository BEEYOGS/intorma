import test from 'node:test';
import assert from 'node:assert/strict';
import { buildThreeTierQuote } from './quote-comparison.ts';

test('buildThreeTierQuote mengembalikan 3 opsi dengan Standar sebagai highlight', () => {
  const opts = buildThreeTierQuote(3, 2);
  assert.equal(opts.length, 3);
  assert.equal(opts[1].highlight, true);
  assert.ok(opts[0].price < opts[1].price && opts[1].price < opts[2].price);
});
