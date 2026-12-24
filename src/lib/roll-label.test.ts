import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateRollLabel } from './roll-label.ts';

test('estimateRollLabel menghitung roll dan diskon volume label waterproof', () => {
  const res = estimateRollLabel({ labelWidthCm: 6, labelHeightCm: 4, qty: 2000, waterproof: true });
  assert.equal(res.rollsNeeded, 2);
  assert.ok(res.metersNeeded > 80);
  assert.equal(res.totalPrice, res.unitPrice * 2000);
});
