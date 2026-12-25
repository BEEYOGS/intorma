import assert from 'node:assert/strict';
import test from 'node:test';
import { artworkChecklistProgress } from './order-checklist';
import { buildOrderShareSummary } from './order-share-card';
import { normalizeSearchTerm, pushSearchHistory } from './search-history';

test('artworkChecklistProgress mendeteksi kesiapan item wajib', () => {
  const incomplete = artworkChecklistProgress(['format', 'bleed']);
  assert.equal(incomplete.criticalReady, false);
  const ready = artworkChecklistProgress(['format', 'resolution', 'typo']);
  assert.equal(ready.criticalReady, true);
  assert.equal(ready.percent, 60);
});

test('buildOrderShareSummary memuat kode, status, dan URL lacak', () => {
  const text = buildOrderShareSummary({
    code: 'INT-2026',
    serviceLabel: 'Kartu Nama',
    statusLabel: 'Dikerjakan',
    price: 75000,
    paid: true,
    trackUrl: 'https://in-torma.vercel.app/lacak/INT-2026',
  });
  assert.match(text, /INT-2026/);
  assert.match(text, /Lunas/);
  assert.match(text, /https:\/\/in-torma\.vercel\.app\/lacak\/INT-2026/);
});

test('pushSearchHistory melakukan deduplikasi tanpa membedakan huruf besar/kecil', () => {
  assert.equal(normalizeSearchTerm('  spanduk   toko '), 'spanduk toko');
  const next = pushSearchHistory('Spanduk', ['banner', 'spanduk', 'kaos']);
  assert.deepEqual(next, ['Spanduk', 'banner', 'kaos']);
});
