import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertLength,
  effectiveDpi,
  eyeletPlan,
  imposeSheet,
  pixelsAtDpi,
  printNote,
  squareMeters,
  toMillimeters,
  viewingRecommendation,
} from './print-tools';

test('konversi satuan panjang memakai acuan mm', () => {
  assert.equal(toMillimeters(3, 'cm'), 30);
  assert.equal(toMillimeters(1, 'in'), 25.4);
  assert.equal(toMillimeters(2.5, 'm'), 2500);
  assert.equal(toMillimeters(0, 'cm'), null);
  assert.equal(toMillimeters(-5, 'cm'), null);
  assert.equal(toMillimeters(200, 'm'), null, 'melebihi batas 100 m');
});

test('convertLength mengisi semua satuan, luas, dan piksel', () => {
  const result = convertLength(3, 'm', 1000);
  assert.ok(result);
  assert.equal(result.mm, 3000);
  assert.equal(result.cm, 300);
  assert.equal(result.m, 3);
  assert.equal(result.inch, 118.11);
  assert.equal(result.areaM2, 3);
  assert.equal(result.pixels[300], 35433);
  assert.equal(convertLength(0, 'cm'), null);
});

test('piksel dan DPI efektif saling konsisten', () => {
  assert.equal(pixelsAtDpi(25.4, 300), 300);
  assert.equal(effectiveDpi(300, 25.4), 300);
  assert.equal(effectiveDpi(300, 50.8), 150);
  assert.equal(pixelsAtDpi(0, 300), null);
});

test('luas meter persegi tetap presisi untuk bahan kecil', () => {
  assert.equal(squareMeters(3000, 1000), 3);
  assert.equal(squareMeters(1000, 1000), 1);
  assert.equal(squareMeters(0, 1000), null);
});

test('mata ayam tersebar di keliling dengan sudut terpakai', () => {
  const plan = eyeletPlan(300, 100, 50);
  assert.equal(plan.count, 16);
  assert.equal(plan.perEdge.top, 7);
  assert.equal(plan.perEdge.left, 3);
  assert.equal(plan.perimeterM, 8);
  const corners = plan.points.filter((point) => point.edge === 'top');
  assert.equal(corners[0].x, 0);
  assert.equal(corners[corners.length - 1].x, 300);
  assert.ok(plan.points.every((point) => point.x >= 0 && point.x <= 300));
});

test('jarak mata ayam dibatasi dan sisi terlalu kecil ditolak', () => {
  const clamped = eyeletPlan(300, 100, 5);
  assert.equal(clamped.spacingCm, 10);
  assert.equal(clamped.count, 80);
  const small = eyeletPlan(15, 100, 50);
  assert.match(String(small.error), /minimal 20 cm/);
  assert.equal(small.count, 0);
});

test('mata ayam berlebih memunculkan peringatan finishing', () => {
  const plan = eyeletPlan(1000, 500, 10);
  assert.ok(plan.count > 120);
  assert.match(String(plan.warning), /mata ayam/);
});

test('imposition memilih orientasi dengan hasil terbanyak', () => {
  const result = imposeSheet({
    sheetWidthMm: 320,
    sheetHeightMm: 480,
    itemWidthMm: 90,
    itemHeightMm: 55,
  });
  assert.equal(result.best?.orientation, 'rotated');
  assert.equal(result.best?.count, 25);
  assert.equal(result.sheetAreaM2, 0.1536);
  assert.ok((result.best?.wastePercent ?? 0) > 0);
});

test('gap dan margin mengurangi jumlah muat', () => {
  const result = imposeSheet({
    sheetWidthMm: 320,
    sheetHeightMm: 480,
    itemWidthMm: 90,
    itemHeightMm: 55,
    gapMm: 5,
    marginMm: 10,
  });
  assert.equal(result.best?.orientation, 'normal');
  assert.equal(result.best?.count, 21);
});

test('desain lebih besar dari bahan menjadi error yang jelas', () => {
  const result = imposeSheet({
    sheetWidthMm: 300,
    sheetHeightMm: 300,
    itemWidthMm: 400,
    itemHeightMm: 100,
  });
  assert.equal(result.best, null);
  assert.match(String(result.error), /lebih besar/);
});

test('rekomendasi DPI menurun seiring jarak baca', () => {
  const near = viewingRecommendation(0.3);
  const far = viewingRecommendation(5);
  assert.equal(near.dpi, 250);
  assert.equal(near.mediaHint, 'Brosur, kartu nama, nota');
  assert.ok(far.dpi < near.dpi);
  assert.ok(far.minTextMm > near.minTextMm);
  assert.ok(far.minTextPt > far.minTextMm);
});

test('jarak baca tidak masuk akal ditolak', () => {
  assert.match(String(viewingRecommendation(0).error), /Jarak baca/);
  assert.match(String(viewingRecommendation(500).error), /Jarak baca/);
});

test('ringkasan SPK melewati baris kosong', () => {
  const note = printNote({
    title: 'SPK-261205-0042-A',
    lines: [
      ['Ukuran', '300 x 100 cm'],
      ['Catatan', ''],
    ],
  });
  assert.equal(note, 'SPK-261205-0042-A\nUkuran: 300 x 100 cm');
});
