import assert from 'node:assert/strict';
import test from 'node:test';
import { validateArtworkResolution } from './artwork-validator';
import { calculateBannerLayout } from './banner-layout';
import { estimatePackagingCost } from './packaging-cost';
import { optimizeSheetNesting } from './sheet-nesting';
import { estimateInkUsage } from './ink-coverage';

test('validateArtworkResolution mendeteksi file tajam dan file buram', () => {
  const ok = validateArtworkResolution({
    pixelWidth: 3000,
    pixelHeight: 2000,
    printWidthCm: 25.4,
    printHeightCm: 16.9,
  });
  assert.equal(ok.quality, 'tajam');
  assert.equal(ok.readyToPrint, true);

  const blur = validateArtworkResolution({
    pixelWidth: 400,
    pixelHeight: 400,
    printWidthCm: 50,
    printHeightCm: 50,
  });
  assert.equal(blur.readyToPrint, false);
  assert.ok(blur.warnings.length >= 1);
});

test('calculateBannerLayout menghitung luas, mata ayam, selongsong, dan berat', () => {
  const layout = calculateBannerLayout({ widthCm: 300, heightCm: 100, spacingCm: 50, gsm: 340, includeSleeve: true });
  assert.equal(layout.areaSqm, 3);
  assert.equal(layout.sleeveLengthCm, 600);
  assert.ok(layout.eyeletCount >= 14);
  assert.ok(layout.estimatedWeightGrams > 1000);
});

test('estimatePackagingCost menambahkan biaya bubble wrap bila diminta', () => {
  const plain = estimatePackagingCost('kardus_kecil', false, 2);
  const bubble = estimatePackagingCost('kardus_kecil', true, 2);
  assert.equal(bubble.totalCost - plain.totalCost, 4000);
});

test('optimizeSheetNesting menemukan orientasi optimal pada lembar A3+', () => {
  const res = optimizeSheetNesting(320, 480, 90, 55, 2, 5);
  assert.ok(res.count >= 24);
  assert.equal(Number((res.efficiencyPercent + res.wastePercent).toFixed(1)), 100);
});

test('estimateInkUsage meningkat sesuai cakupan tinta dan jumlah pass', () => {
  const light = estimateInkUsage(2, 'ringan', 180_000, 1);
  const heavy = estimateInkUsage(2, 'penuh', 180_000, 2);
  assert.ok(heavy.milliliters > light.milliliters);
  assert.ok(heavy.estimatedCostRp > light.estimatedCostRp);
});
