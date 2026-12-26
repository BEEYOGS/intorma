import test from 'node:test';
import assert from 'node:assert/strict';
import { getProofChecklist } from './proof-checklist.ts';

test('getProofChecklist mengembalikan item dasar + spesifik per produk', () => {
  const spanduk = getProofChecklist('spanduk');
  assert.ok(spanduk.length >= 5);
  assert.ok(spanduk.some((i) => i.includes('mata ayam')));

  const stiker = getProofChecklist('stiker');
  assert.ok(stiker.some((i) => i.includes('kiss-cut')));
});
