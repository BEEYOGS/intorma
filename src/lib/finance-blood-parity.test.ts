import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTaxInvoice } from './tax-invoice';
import { calculateDpSplit, type DpPercent } from './dp-split';
import { roundPrettyPrice } from './price-tier';
import {
  bloodDpSplit,
  bloodRoundPrettyPrice,
  bloodTaxInvoice,
  getBloodWasmDiagnostics,
} from '../../server/lib/blood-wasm';

test('Blood WASM parity: tax invoice PPN & PPh 23 (exclude dan include)', async () => {
  const cases = [
    { amount: 0, ppnRatePercent: 11, ppnIncluded: false, applyPph23: false },
    { amount: 1_000_000, ppnRatePercent: 11, ppnIncluded: false, applyPph23: true },
    { amount: 1_110_000, ppnRatePercent: 11, ppnIncluded: true, applyPph23: false },
    { amount: 2_775_000, ppnRatePercent: 11, ppnIncluded: true, applyPph23: true },
    { amount: 345_678, ppnRatePercent: 12, ppnIncluded: false, applyPph23: true },
    { amount: 500_001, ppnRatePercent: 11, ppnIncluded: true, applyPph23: true },
  ];
  for (const input of cases) {
    const ts = calculateTaxInvoice(input);
    const wasm = await bloodTaxInvoice(input);
    assert.equal(wasm.engine, 'blood-wasm');
    assert.equal(wasm.dpp, ts.dpp, `dpp mismatch for ${JSON.stringify(input)}`);
    assert.equal(wasm.ppnAmount, ts.ppnAmount, `ppn mismatch for ${JSON.stringify(input)}`);
    assert.equal(wasm.grossTotal, ts.grossTotal, `gross mismatch for ${JSON.stringify(input)}`);
    assert.equal(wasm.pph23Amount, ts.pph23Amount, `pph23 mismatch for ${JSON.stringify(input)}`);
    assert.equal(wasm.netPayable, ts.netPayable, `net mismatch for ${JSON.stringify(input)}`);
  }
});

test('Blood WASM parity: DP split (30/50/70/100) dibulatkan ke Rp1.000', async () => {
  const totals = [0, 500, 1_500, 48_000, 105_000, 123_456, 250_000, 1_750_000];
  const pcts: DpPercent[] = [30, 50, 70, 100];
  for (const total of totals) {
    for (const pct of pcts) {
      const ts = calculateDpSplit(total, pct);
      const wasm = await bloodDpSplit(total, pct);
      assert.equal(wasm.engine, 'blood-wasm');
      assert.equal(wasm.dpAmount, ts.dpAmount, `dp mismatch for ${total}@${pct}%`);
      assert.equal(wasm.remainingAmount, ts.remainingAmount, `rem mismatch for ${total}@${pct}%`);
    }
  }
});

test('Blood WASM parity: roundPrettyPrice kelipatan Rp500/1.000/5.000', async () => {
  const values = [0, 1, 499, 500, 501, 12_340, 15_000, 99_100, 245_001];
  const steps: Array<500 | 1000 | 5000> = [500, 1000, 5000];
  for (const v of values) {
    for (const step of steps) {
      const wasm = await bloodRoundPrettyPrice(v, step);
      assert.equal(wasm.engine, 'blood-wasm');
      assert.equal(wasm.price, roundPrettyPrice(v, step), `price mismatch for ${v}@${step}`);
    }
  }
});

test('Blood WASM diagnostics memuat seluruh 27 simbol @export', async () => {
  const diag = await getBloodWasmDiagnostics();
  assert.equal(diag.loaded, true);
  assert.equal(diag.engine, 'blood-wasm');
  assert.ok(diag.exports.length >= 27, `expected >=27 exports, got ${diag.exports.length}`);
  for (const sym of [
    'intorma_tax_dpp',
    'intorma_tax_ppn',
    'intorma_tax_pph23',
    'intorma_tax_net_payable',
    'intorma_dp_split_amount',
    'intorma_round_pretty_price',
  ]) {
    assert.ok(diag.exports.includes(sym), `missing export ${sym}`);
  }
});
