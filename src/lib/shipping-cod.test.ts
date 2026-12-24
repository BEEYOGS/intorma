import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateShippingCod } from './shipping-cod.ts';

test('calculateShippingCod menghitung fee COD 3% dan asuransi 0.5%', () => {
  const res = calculateShippingCod({ goodsValue: 1_000_000, shippingFee: 20_000, withInsurance: true });
  assert.equal(res.codFee, 30600);
  assert.equal(res.insuranceFee, 5000);
  assert.equal(res.totalCod, 1_055_600);
});
