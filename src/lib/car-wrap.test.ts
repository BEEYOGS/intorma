import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateCarWrap } from './car-wrap.ts';

test('estimateCarWrap menghitung full wrap MPV dengan laminasi', () => {
  const res = estimateCarWrap({ vehicle: 'mpv_suv', coverage: 'full', withLamination: true });
  assert.equal(res.areaM2, 16);
  assert.equal(res.totalPrice, res.materialCost + res.installCost);
});
