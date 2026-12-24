import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatePinKeychain } from './pin-keychain.ts';

test('estimatePinKeychain menghitung ganci akrilik dua sisi dan diskon 100 pcs', () => {
  const res = estimatePinKeychain({ item: 'ganci_akrilik', qty: 100, doubleSided: true });
  assert.equal(res.unitPrice, 13500);
  assert.equal(res.totalPrice, 1350000);
});
