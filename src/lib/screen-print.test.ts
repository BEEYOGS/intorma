import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateScreenPrint } from './screen-print.ts';

test('estimateScreenPrint menambahkan biaya afdruk screen per warna', () => {
  const res = estimateScreenPrint({ qty: 24, colors: 3, inkType: 'plastisol', isA3: true });
  assert.equal(res.screenSetupCost, 105000);
  assert.equal(res.grandTotal, res.unitTotal * 24 + 105000);
});

test('estimateScreenPrint jasa saja tanpa kaos', () => {
  const res = estimateScreenPrint({ qty: 12, colors: 2, inkType: 'rubber', includeShirt: false });
  assert.equal(res.unitTotal, res.unitPrintCost);
});
