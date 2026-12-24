import test from 'node:test';
import assert from 'node:assert/strict';
import { maskEmail, maskPhone } from './pii-mask.ts';

test('maskPhone menyamarkan digit tengah nomor Indonesia', () => {
  const masked = maskPhone('0812-3456-7890');
  assert.equal(masked, '0812*****890');
  assert.equal(maskPhone(''), '-');
  assert.equal(maskPhone('1234'), '****');
});

test('maskEmail menyamarkan bagian lokal dan mempertahankan domain', () => {
  assert.equal(maskEmail('budi.santoso@gmail.com'), 'bu*****@gmail.com');
  assert.equal(maskEmail('ab@domain.id'), 'a*@domain.id');
  assert.equal(maskEmail('invalid-email'), '-');
});
