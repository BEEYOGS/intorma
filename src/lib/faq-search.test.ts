import test from 'node:test';
import assert from 'node:assert/strict';
import { filterFaqEntries } from './faq-search.ts';

test('filterFaqEntries menyaring FAQ sesuai kata kunci', () => {
  const qris = filterFaqEntries('qris');
  assert.equal(qris.length, 1);
  assert.match(qris[0].a, /Midtrans/);
  assert.equal(filterFaqEntries('').length, 4);
});
