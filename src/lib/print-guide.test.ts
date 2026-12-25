import assert from 'node:assert/strict';
import test from 'node:test';
import { PRINT_GUIDE_CATEGORIES, recommendPrintMaterial } from './print-guide';

test('daftar kategori panduan mencakup 5 kebutuhan cetak utama', () => {
  assert.equal(PRINT_GUIDE_CATEGORIES.length, 5);
  assert.ok(PRINT_GUIDE_CATEGORIES.every((c) => c.id && c.label && c.hint));
});

test('spanduk outdoor premium menyarankan Flexi Korea 440 gsm tahan air', () => {
  const rec = recommendPrintMaterial({ category: 'spanduk', environment: 'outdoor', budget: 'premium' });
  assert.match(rec.material, /440 gsm/);
  assert.equal(rec.waterproof, true);
  assert.ok(rec.tips.length >= 1);
  assert.equal(rec.suggestedServiceId, 'spanduk-flexi');
});

test('stiker hemat indoor menyarankan Chromo (tidak tahan air)', () => {
  const rec = recommendPrintMaterial({ category: 'stiker', environment: 'indoor', budget: 'hemat' });
  assert.match(rec.material, /Chromo/i);
  assert.equal(rec.waterproof, false);
});

test('stiker outdoor selalu menyarankan Vinyl tahan air', () => {
  const rec = recommendPrintMaterial({ category: 'stiker', environment: 'outdoor', budget: 'hemat' });
  assert.match(rec.material, /Vinyl/i);
  assert.equal(rec.waterproof, true);
});

test('kartu premium menyarankan Art Carton 310 gsm dengan laminasi', () => {
  const rec = recommendPrintMaterial({ category: 'kartu', environment: 'indoor', budget: 'premium' });
  assert.match(rec.material, /310 gsm/);
  assert.match(rec.material, /Laminasi/i);
});

test('kaos outdoor menyarankan Combed 24s DTF Premium', () => {
  const rec = recommendPrintMaterial({ category: 'kaos', environment: 'outdoor', budget: 'standar' });
  assert.match(rec.material, /DTF Premium/i);
  assert.equal(rec.suggestedServiceId, 'kaos-dtf');
});
