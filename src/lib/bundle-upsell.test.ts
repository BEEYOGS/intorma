import test from 'node:test';
import assert from 'node:assert/strict';
import { getUpsellSuggestions } from './bundle-upsell.ts';

test('getUpsellSuggestions mengembalikan rekomendasi relevan per kategori', () => {
  const list = getUpsellSuggestions('kartu_nama');
  assert.ok(list.length >= 2);
  assert.match(list[0].title, /Stempel/);
});
