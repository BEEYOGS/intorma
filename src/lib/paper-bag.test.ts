import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatePaperBag } from './paper-bag.ts';

test('estimatePaperBag menambahkan biaya pond dan diskon MOQ', () => {
  const res = estimatePaperBag({ material: 'ivory_230', qty: 250, size: 'sedang', withRibbonHandle: true });
  assert.equal(res.pondFee, 75000);
  assert.equal(res.totalPrice, res.unitPrice * 250 + 75000);
});
