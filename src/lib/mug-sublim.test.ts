import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateMugBatch } from './mug-sublim.ts';

test('estimateMugBatch menghitung kertas A4, waktu press, dan diskon grosir', () => {
  const res = estimateMugBatch({ qty: 60, withIndividualBox: true });
  assert.equal(res.sublimSheetsA4, 20);
  assert.equal(res.boxesNeeded, 60);
  assert.equal(res.unitPrice, 22500);
  assert.equal(res.totalPrice, 60 * 22500);
  assert.equal(res.pressMinutesTotal, 210);
});

test('estimateMugBatch harga curah di bawah 24 pcs memakai tarif satuan normal', () => {
  const res = estimateMugBatch({ qty: 10 });
  assert.equal(res.unitPrice, 25000);
  assert.equal(res.boxesNeeded, 1);
});
