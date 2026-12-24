import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateBrochure } from './brochure-calc.ts';

test('estimateBrochure menghitung lipat tiga dan diskon volume besar', () => {
  const res = estimateBrochure({ size: 'a4', qty: 1000, doubleSided: true, fold: 'tri_fold' });
  assert.equal(res.foldFee, 250000);
  assert.equal(res.totalPrice, res.unitPrice * 1000 + 250000);
});
