import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToCmyk } from './cmyk-convert.ts';

test('hexToCmyk mengonversi hitam dan merah murni dengan benar', () => {
  assert.deepEqual(hexToCmyk('#000000').cmyk, { c: 0, m: 0, y: 0, k: 100 });
  const red = hexToCmyk('#ff0000');
  assert.deepEqual(red.cmyk, { c: 0, m: 100, y: 100, k: 0 });
  assert.ok(red.gamutWarning);
});
