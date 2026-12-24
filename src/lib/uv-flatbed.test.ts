import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateUvFlatbed } from './uv-flatbed.ts';

test('estimateUvFlatbed menambahkan tinta putih dan spot varnish', () => {
  const basic = estimateUvFlatbed({ widthCm: 10, heightCm: 10, qty: 10 });
  const premium = estimateUvFlatbed({
    widthCm: 10,
    heightCm: 10,
    qty: 10,
    withWhiteInk: true,
    withSpotVarnish: true,
  });
  assert.ok(premium.unitPrintCost > basic.unitPrintCost);
  assert.equal(premium.setupFee, 25000);
  assert.equal(premium.totalCost, 25000 + premium.unitPrintCost * 10);
});
