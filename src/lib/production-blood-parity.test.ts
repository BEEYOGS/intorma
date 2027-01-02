import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateStickerSheet } from './sticker-sheet';
import { evaluateMarginHealth } from './margin-check';
import { SEASONAL_PROMOS, computeSeasonalCashback } from './cashback-promo';
import {
  bloodMarginMinPrice,
  bloodSeasonalCashback,
  bloodStickerSheetA3,
  getBloodWasmDiagnostics,
} from '../../server/lib/blood-wasm';

test('Blood WASM parity: sticker sheet A3+ yield & sheets needed', async () => {
  const cases = [
    { w: 5, h: 5, qty: 100, gap: 0.3 },
    { w: 9, h: 5.5, qty: 100, gap: 0.3 },
    { w: 4, h: 6, qty: 250, gap: 0.2 },
    { w: 10, h: 15, qty: 30, gap: 0.3 },
  ];
  for (const c of cases) {
    const ts = calculateStickerSheet({
      itemWidthCm: c.w,
      itemHeightCm: c.h,
      qty: c.qty,
      gapCm: c.gap,
    });
    const wasm = await bloodStickerSheetA3(c.w, c.h, c.qty, c.gap);
    assert.equal(wasm.engine, 'blood-wasm');
    assert.equal(wasm.perSheet, ts.perSheet, `perSheet mismatch ${JSON.stringify(c)}`);
    assert.equal(wasm.sheetsNeeded, ts.sheetsNeeded, `sheetsNeeded mismatch ${JSON.stringify(c)}`);
  }
});

test('Blood WASM parity: margin health recommended min price (35%) & status code', async () => {
  for (const hpp of [0, 500, 10_000, 32_500, 65_000, 123_456, 750_000]) {
    const price = hpp * 2;
    const ts = evaluateMarginHealth(hpp, price);
    const wasm = await bloodMarginMinPrice(hpp, price);
    assert.equal(wasm.engine, 'blood-wasm');
    assert.equal(wasm.recommendedMinPrice, ts.recommendedMinPrice, `minPrice mismatch for ${hpp}`);
    const expectedCode = ts.status === 'SEHAT' ? 2 : ts.status === 'TIPIS' ? 1 : 0;
    assert.equal(wasm.statusCode, expectedCode, `status mismatch for ${hpp}`);
  }
});

test('Blood WASM parity: seasonal cashback promos', async () => {
  for (const promo of SEASONAL_PROMOS) {
    for (const amount of [0, promo.minOrder - 1, promo.minOrder, promo.minOrder + 250_000, 5_000_000]) {
      const ts = computeSeasonalCashback(amount, promo);
      const wasm = await bloodSeasonalCashback(
        amount,
        promo.minOrder,
        promo.cashbackPercent,
        promo.maxCashback,
      );
      assert.equal(wasm.engine, 'blood-wasm');
      assert.equal(wasm.cashback, ts, `cashback mismatch ${promo.id} @ ${amount}`);
    }
  }
});

test('Blood WASM diagnostics memuat seluruh 40 simbol @export', async () => {
  const diag = await getBloodWasmDiagnostics();
  assert.equal(diag.loaded, true);
  assert.equal(diag.engine, 'blood-wasm');
  assert.ok(diag.exports.length >= 40, `expected >=40 exports, got ${diag.exports.length}`);
  for (const sym of [
    'intorma_sticker_per_sheet',
    'intorma_sticker_sheets_needed',
    'intorma_margin_min_price',
    'intorma_margin_status_code',
    'intorma_seasonal_cashback',
  ]) {
    assert.ok(diag.exports.includes(sym), `missing export ${sym}`);
  }
});
