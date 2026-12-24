import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePrepressFile } from './prepress';

test('cetak dekat: 300 PPI & rasio cocok dinyatakan ok', () => {
  // 10 cm = 3.937 in; 1200 px => ~305 PPI
  const report = analyzePrepressFile({
    fileName: 'stiker.png',
    fileType: 'image/png',
    widthPx: 1200,
    heightPx: 1200,
    widthCm: 10,
    heightCm: 10,
    category: 'print',
    serviceId: 'stiker-vinyl',
  });
  assert.equal(report.isLargeFormat, false);
  assert.equal(report.targetMinPpi, 300);
  assert.ok((report.effectivePpi ?? 0) >= 300);
  assert.equal(report.hasWarning, false);
  assert.equal(report.hasCritical, false);
  assert.match(report.bleedRecommendation, /3 mm/i);
});

test('cetak dekat: resolusi rendah dan rasio tidak cocok ditandai bad', () => {
  const report = analyzePrepressFile({
    fileName: 'flyer.jpg',
    fileType: 'image/jpeg',
    widthPx: 400,
    heightPx: 200,
    widthCm: 21,
    heightCm: 29.7,
    category: 'print',
    serviceId: 'flyer-a4',
  });
  assert.equal(report.hasCritical, true);
  const resCheck = report.checks.find((c) => c.key === 'resolution');
  const aspectCheck = report.checks.find((c) => c.key === 'aspect');
  assert.equal(resCheck?.tone, 'bad');
  assert.equal(aspectCheck?.tone, 'bad');
});

test('cetak besar spanduk: 80 PPI dianggap layak dan mengingatkan bangsi 3-5 cm', () => {
  // 300x100 cm = 118.11x39.37 in -> 9600x3200 px ~= 81 PPI
  const report = analyzePrepressFile({
    fileName: 'spanduk.jpg',
    widthPx: 9600,
    heightPx: 3200,
    widthCm: 300,
    heightCm: 100,
    category: 'print',
    serviceId: 'spanduk-flexi',
  });
  assert.equal(report.isLargeFormat, true);
  assert.equal(report.targetMinPpi, 72);
  assert.equal(report.hasCritical, false);
  assert.equal(report.hasWarning, false);
  assert.match(report.bleedRecommendation, /3–5 cm/i);
});

test('file vektor PDF/CDR tidak mengarang angka PPI dan tetap memberi pengingat CMYK/bleed', () => {
  const report = analyzePrepressFile({
    fileName: 'desain-final.cdr',
    widthCm: 10,
    heightCm: 5,
    category: 'print',
    serviceId: 'stiker',
  });
  assert.equal(report.effectivePpi, null);
  assert.equal(report.checks.some((c) => c.key === 'format' && c.tone === 'ok'), true);
  assert.equal(report.checks.some((c) => c.key === 'bleed'), true);
});
