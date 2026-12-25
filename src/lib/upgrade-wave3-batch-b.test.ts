import assert from 'node:assert/strict';
import test from 'node:test';
import { hexToRgb, isRichBlack, rgbToCmyk } from './color-hex-utils';
import { checkPrintText } from './text-print-check';
import { maxReadableDistanceMeters, minReadableFontPt } from './font-size-distance';
import { buildProductionFileName } from './file-name-cleaner';
import { getBleedPreset } from './bleed-preset';

test('hexToRgb dan rgbToCmyk mengonversi warna dasar dengan benar', () => {
  const red = hexToRgb('#ff0000');
  assert.deepEqual(red, { r: 255, g: 0, b: 0 });
  assert.deepEqual(rgbToCmyk(red!), { c: 0, m: 100, y: 100, k: 0 });
  assert.equal(isRichBlack({ c: 100, m: 100, y: 100, k: 100 }), true);
});

test('checkPrintText menemukan spasi ganda, huruf kapital berlebihan, dan nomor pendek', () => {
  const issues = checkPrintText('PROMO  BESAR  HARI INI HUB 0812345!!!');
  assert.ok(issues.some((i) => i.code === 'double_space'));
  assert.ok(issues.some((i) => i.code === 'double_punct'));
  assert.ok(issues.some((i) => i.code === 'short_phone'));
});

test('minReadableFontPt dan maxReadableDistanceMeters konsisten dengan jarak pandang', () => {
  assert.ok(minReadableFontPt(6) > minReadableFontPt(2));
  assert.equal(maxReadableDistanceMeters(2.5), 3);
});

test('buildProductionFileName menghasilkan nama file standar studio', () => {
  const name = buildProductionFileName({
    orderCode: 'INT-101',
    serviceId: 'spanduk flexi',
    sizeLabel: '300x100',
    qty: 2,
    ext: '.PDF',
    date: new Date(2026, 11, 25),
  });
  assert.equal(name, '20261225_INT-101_SPANDUK-FLEXI_300X100_2PCS.pdf');
});

test('getBleedPreset mengembalikan preset valid untuk spanduk dan kartu nama', () => {
  assert.equal(getBleedPreset('spanduk').safeMarginMm, 40);
  assert.equal(getBleedPreset('kartu-nama').bleedMm, 2);
});
