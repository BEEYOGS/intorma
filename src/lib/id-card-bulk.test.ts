import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateIdCardBulk } from './id-card-bulk.ts';

test('estimateIdCardBulk menghitung diskon grosir dengan holder dan QR serial', () => {
  const res = estimateIdCardBulk({ qty: 100, doubleSided: true, withHolder: true, withQrSerial: true });
  assert.equal(res.totalPrice, res.unitPrice * 100);
  assert.ok(res.unitPrice < 16500);
});
