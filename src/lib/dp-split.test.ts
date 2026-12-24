import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDpSplit } from './dp-split.ts';

test('calculateDpSplit membulatkan DP ke ribuan ke atas dan menjaga total tetap pas', () => {
  const res = calculateDpSplit(125500, 50);
  assert.equal(res.dpAmount, 63000);
  assert.equal(res.remainingAmount, 62500);
  assert.equal(res.dpAmount + res.remainingAmount, 125500);
});

test('calculateDpSplit lunas 100% menyisakan 0', () => {
  const res = calculateDpSplit(200000, 100);
  assert.equal(res.dpAmount, 200000);
  assert.equal(res.remainingAmount, 0);
});
