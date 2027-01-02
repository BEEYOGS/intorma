import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePrintPreflight } from './print-preflight';
import { evaluateLoyalty } from './loyalty-points';
import {
  bloodLoyaltySummary,
  bloodPrintPreflight,
  getBloodWasmDiagnostics,
} from '../../server/lib/blood-wasm';

test('Blood WASM parity: print preflight DPI & grade (indoor_a3 & outdoor_banner)', async () => {
  const cases = [
    { pixelWidth: 3543, pixelHeight: 4724, targetWidthCm: 30, targetHeightCm: 40, usage: 'indoor_a3' as const },
    { pixelWidth: 2000, pixelHeight: 2000, targetWidthCm: 29.7, targetHeightCm: 29.7, usage: 'indoor_a3' as const },
    { pixelWidth: 400, pixelHeight: 400, targetWidthCm: 30, targetHeightCm: 30, usage: 'indoor_a3' as const },
    { pixelWidth: 7200, pixelHeight: 2400, targetWidthCm: 300, targetHeightCm: 100, usage: 'outdoor_banner' as const },
    { pixelWidth: 12000, pixelHeight: 4000, targetWidthCm: 300, targetHeightCm: 100, usage: 'outdoor_banner' as const },
  ];
  for (const input of cases) {
    const ts = evaluatePrintPreflight(input);
    const wasm = await bloodPrintPreflight(input);
    assert.equal(wasm.engine, 'blood-wasm');
    assert.equal(wasm.effectiveDpi, ts.effectiveDpi, `dpi mismatch ${JSON.stringify(input)}`);
    assert.equal(wasm.grade, ts.grade, `grade mismatch ${JSON.stringify(input)}`);
  }
});

test('Blood WASM parity: loyalty tier, points, and redeemable Rupiah', async () => {
  const spends = [0, 9_999, 500_000, 999_999, 1_000_000, 1_500_000, 3_000_000, 3_030_000, 9_999_999, 10_000_000, 15_550_000];
  for (const spend of spends) {
    const ts = evaluateLoyalty(spend);
    const wasm = await bloodLoyaltySummary(spend);
    assert.equal(wasm.engine, 'blood-wasm');
    assert.equal(wasm.tier, ts.tier, `tier mismatch for ${spend}`);
    assert.equal(wasm.pointsEarned, ts.pointsEarned, `points mismatch for ${spend}`);
    assert.equal(wasm.redeemableRupiah, ts.redeemableRupiah, `rupiah mismatch for ${spend}`);
  }
});

test('Blood WASM diagnostics memuat seluruh 35 simbol @export', async () => {
  const diag = await getBloodWasmDiagnostics();
  assert.equal(diag.loaded, true);
  assert.equal(diag.engine, 'blood-wasm');
  assert.ok(diag.exports.length >= 35, `expected >=35 exports, got ${diag.exports.length}`);
  for (const sym of [
    'intorma_preflight_dpi',
    'intorma_preflight_grade',
    'intorma_loyalty_tier_code',
    'intorma_loyalty_points',
  ]) {
    assert.ok(diag.exports.includes(sym), `missing export ${sym}`);
  }
});
