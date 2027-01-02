import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTaxInvoice } from './tax-invoice';
import { calculateDpSplit, type DpPercent } from './dp-split';
import { roundPrettyPrice } from './price-tier';
import { calculateExpressQuote, type ExpressTierId } from './express-tier';
import { computeBulkDiscount } from './wholesale-tier';
import {
  bloodBulkDiscount,
  bloodDpSplit,
  bloodExpressQuote,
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

test('Blood WASM parity: express tier surcharge & final price', async () => {
  const tiers: Array<{ id: ExpressTierId; code: 0 | 1 | 2 }> = [
    { id: 'reguler', code: 0 },
    { id: 'express_24h', code: 1 },
    { id: 'kilat_same_day', code: 2 },
  ];
  for (const base of [0, 20_000, 40_000, 100_000, 375_000]) {
    for (const tier of tiers) {
      const ts = calculateExpressQuote(base, 3, tier.id);
      const wasm = await bloodExpressQuote(base, tier.code);
      assert.equal(wasm.engine, 'blood-wasm');
      assert.equal(wasm.surcharge, ts.surcharge, `surcharge mismatch ${base}@${tier.id}`);
      assert.equal(wasm.finalPrice, ts.finalPrice, `finalPrice mismatch ${base}@${tier.id}`);
    }
  }
});

test('Blood WASM parity: wholesale bulk discount tiers', async () => {
  for (const qty of [1, 9, 10, 24, 25, 49, 50, 99, 100, 250]) {
    for (const unit of [0, 1_500, 10_000, 37_500]) {
      const ts = computeBulkDiscount(unit, qty);
      const wasm = await bloodBulkDiscount(unit, qty);
      assert.equal(wasm.engine, 'blood-wasm');
      assert.equal(wasm.discountPercent, ts.discountPercent, `pct mismatch ${unit}x${qty}`);
      assert.equal(wasm.net, ts.net, `net mismatch ${unit}x${qty}`);
    }
  }
});

test('Blood WASM diagnostics memuat seluruh 31 simbol @export', async () => {
  const diag = await getBloodWasmDiagnostics();
  assert.equal(diag.loaded, true);
  assert.equal(diag.engine, 'blood-wasm');
  assert.ok(diag.exports.length >= 31, `expected >=31 exports, got ${diag.exports.length}`);
  for (const sym of [
    'intorma_tax_dpp',
    'intorma_tax_ppn',
    'intorma_tax_pph23',
    'intorma_tax_net_payable',
    'intorma_dp_split_amount',
    'intorma_round_pretty_price',
    'intorma_express_surcharge',
    'intorma_express_final_price',
    'intorma_bulk_discount_pct',
    'intorma_bulk_net_total',
  ]) {
    assert.ok(diag.exports.includes(sym), `missing export ${sym}`);
  }
});
