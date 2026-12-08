import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildFileName,
  contrastGrade,
  contrastRatio,
  preflightCheck,
  productionLabel,
} from './design-tools';

test('preflight menandai resolusi rendah dan bleed tipis', () => {
  const result = preflightCheck({
    widthCm: 100,
    heightCm: 50,
    pxWidth: 3000,
    pxHeight: 1500,
    targetDpi: 300,
    bleedMm: 0,
  });
  assert.ok(result);
  assert.equal(result.status, 'bad');
  assert.ok(result.effectiveDpi < 150);
  assert.ok(result.messages.some((message) => message.includes('Bleed')));
});

test('preflight aman untuk file 300 DPI dengan bleed', () => {
  const result = preflightCheck({
    widthCm: 20,
    heightCm: 10,
    pxWidth: Math.ceil((20 / 2.54) * 300),
    pxHeight: Math.ceil((10 / 2.54) * 300),
    targetDpi: 300,
    bleedMm: 3,
  });
  assert.ok(result);
  assert.equal(result.status, 'ok');
  assert.ok(result.bleedWidthPx > result.requiredWidthPx);
});

test('preflight menolak input kosong', () => {
  assert.equal(
    preflightCheck({ widthCm: 0, heightCm: 10, pxWidth: 100, pxHeight: 100, targetDpi: 300, bleedMm: 3 }),
    null,
  );
});

test('nama file dibersihkan dan diberi versi', () => {
  assert.equal(
    buildFileName({
      orderCode: 'INT-011226001',
      customer: 'Budi Santoso!',
      item: 'Banner Ulang Tahun',
      version: 'v2',
      extension: '.PDF',
    }),
    'INT-011226001_BUDI-SANTOSO_BANNER-ULANG-TAHUN_V2.pdf',
  );
});

test('label produksi memuat data penting', () => {
  const text = productionLabel({
    spkNo: 'SPK-011226001',
    orderCode: 'INT-011226001',
    customer: 'Budi',
    item: 'Banner',
    size: '300 x 100 cm',
    quantity: '1',
    deadline: '2026-12-01',
    designer: 'Dinda',
    note: 'Mata ayam 50 cm',
  });
  assert.match(text, /SPK-011226001/);
  assert.match(text, /Mata ayam 50 cm/);
});

test('kontras teks mengikuti WCAG', () => {
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#777777', '#ffffff'), 4.48);
  assert.equal(contrastGrade(21), 'AAA');
  assert.equal(contrastGrade(4.5), 'AA');
  assert.equal(contrastGrade(2), 'Gagal');
  assert.equal(contrastRatio('bukan-hex', '#fff'), null);
});
