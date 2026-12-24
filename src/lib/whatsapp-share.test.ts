import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWaShareUrl } from './whatsapp-share.ts';

test('buildWaShareUrl menormalisasi nomor dan meng-encode teks', () => {
  const url = buildWaShareUrl('0896-1760-7952', 'Halo in.torma!');
  assert.equal(url, 'https://wa.me/6289617607952?text=Halo%20in.torma!');
});
