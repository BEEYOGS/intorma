import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateToteBag } from './tote-bag.ts';

test('estimateToteBag menghitung kanvas resleting 2 sisi dengan diskon grosir', () => {
  const res = estimateToteBag({ material: 'kanvas', qty: 100, doubleSided: true, withZipper: true });
  assert.equal(res.totalPrice, res.unitPrice * 100);
  assert.ok(res.unitPrice < 44500);
});
