import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatePhotoPrint } from './photo-print.ts';

test('estimatePhotoPrint menghitung foto 10R dengan bingkai dan laminasi kanvas', () => {
  const res = estimatePhotoPrint({ size: '10R', qty: 2, withFrame: true, withCanvasLam: true });
  assert.equal(res.totalPrice, res.unitPrice * 2);
  assert.ok(res.unitPrice > 90000);
});
