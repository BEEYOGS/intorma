import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTaxInvoice } from './tax-invoice.ts';

test('calculateTaxInvoice mode eksklusif PPN 11% dan PPh 23 2%', () => {
  const res = calculateTaxInvoice({ amount: 1_000_000, ppnRatePercent: 11, applyPph23: true });
  assert.equal(res.dpp, 1_000_000);
  assert.equal(res.ppnAmount, 110_000);
  assert.equal(res.grossTotal, 1_110_000);
  assert.equal(res.pph23Amount, 20_000);
  assert.equal(res.netPayable, 1_090_000);
});

test('calculateTaxInvoice mode inklusif memecah DPP dari total', () => {
  const res = calculateTaxInvoice({ amount: 1_110_000, ppnRatePercent: 11, ppnIncluded: true });
  assert.equal(res.dpp, 1_000_000);
  assert.equal(res.ppnAmount, 110_000);
});
