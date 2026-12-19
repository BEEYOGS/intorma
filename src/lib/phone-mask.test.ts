import test from 'node:test';
import assert from 'node:assert/strict';
import { maskPhone, maskPhonesInText, containsPhone } from './phone-mask';

test('maskPhone menyisakan 4 digit terakhir', () => {
  assert.equal(maskPhone('628123456789'), '***6789');
});

test('maskPhone pendek', () => {
  assert.equal(maskPhone('123'), '****');
});

test('maskPhonesInText', () => {
  const out = maskPhonesInText('hubungi 628123456789 sekarang');
  assert.ok(!out.includes('628123456789'));
  assert.match(out, /\*\*\*6789/);
});

test('containsPhone', () => {
  assert.equal(containsPhone('no hp 628123456789'), true);
  assert.equal(containsPhone('tanpa nomor'), false);
});
