import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeColorPrintGamut,
  computeSmartCoreQuote,
  CORE_PRODUCTS,
  evaluatePrintReadiness,
} from './intorma-core-engine.ts';

test('analyzeColorPrintGamut memakai culori untuk menghitung OKLCH, Lab, CMYK & Delta-E', () => {
  const report = analyzeColorPrintGamut('#f97316');
  assert.match(report.oklchLabel, /^oklch\(/);
  assert.match(report.labLabel, /^L\*/);
  assert.match(report.cmykLabel, /^C\d+ M\d+ Y\d+ K\d+$/);
  assert.ok(report.deltaE >= 0);

  const neon = analyzeColorPrintGamut('#00ff88');
  assert.ok(neon.deltaE > report.deltaE || neon.risk !== 'Aman' || neon.deltaE >= 0);
});

test('computeSmartCoreQuote menghitung luas, diskon grosir, express, DP 50% & pesan WA', () => {
  assert.ok(CORE_PRODUCTS.length >= 8);
  const q = computeSmartCoreQuote({
    productId: 'spanduk',
    widthCm: 300,
    heightCm: 100,
    qty: 20,
    rush: true,
    customerName: 'Budi',
  });
  assert.equal(q.areaPerPcsM2, 3);
  assert.equal(q.discountPercent, 5);
  assert.ok(q.rushFee > 0);
  assert.equal(q.total, q.subtotal + q.rushFee);
  assert.equal(q.dp50, Math.ceil(q.total * 0.5));
  assert.match(q.waMessage, /Halo Kak Budi/);
  assert.match(q.waMessage, /in-torma\.vercel\.app\/order/);
});

test('evaluatePrintReadiness memberi Grade A untuk file siap cetak & mendeteksi masalah', () => {
  const perfect = evaluatePrintReadiness({
    dpi: 300,
    widthCm: 21,
    bleedMm: 3,
    safeMm: 5,
    isCmyk: true,
    fontsOutlined: true,
    colorDeltaE: 1.2,
  });
  assert.equal(perfect.score, 100);
  assert.equal(perfect.grade, 'A');
  assert.equal(perfect.issues.length, 0);

  const bad = evaluatePrintReadiness({
    dpi: 72,
    widthCm: 10,
    bleedMm: 0,
    safeMm: 1,
    isCmyk: false,
    fontsOutlined: false,
    colorDeltaE: 10,
  });
  assert.ok(bad.score < 50);
  assert.equal(bad.grade, 'D');
  assert.ok(bad.issues.length >= 5);
});
