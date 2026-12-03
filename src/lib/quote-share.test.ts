import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuoteShareText } from './quote-share';

test('buildQuoteShareText memuat layanan, rincian, total, dan estimasi hari', () => {
  const text = buildQuoteShareText({
    serviceName: 'Spanduk Flexi',
    dimension: 'Ukuran 300 × 100 cm',
    lines: [
      { label: 'Cetak Flexi', detail: '3 m² × Rp25.000', amount: 75000 },
      { label: 'Mata ayam', detail: '6 pcs (4 gratis)', amount: 4000 },
    ],
    total: 79000,
    days: 2,
  });

  assert.match(text, /\*Spanduk Flexi\*/);
  assert.match(text, /Ukuran 300 × 100 cm/);
  assert.match(text, /- Cetak Flexi \(3 m² × Rp25\.000\): Rp75\.000/);
  assert.match(text, /- Mata ayam \(6 pcs \(4 gratis\)\): Rp4\.000/);
  assert.match(text, /\*Total estimasi: Rp79\.000\*/);
  assert.match(text, /± 2 hari/);
});

test('buildQuoteShareText melewati dimensi dan estimasi hari bila kosong', () => {
  const text = buildQuoteShareText({
    serviceName: 'Stiker',
    lines: [{ label: 'Harga dasar', amount: 10000 }],
    total: null,
    days: 0,
  });

  assert.doesNotMatch(text, /Ukuran/);
  assert.doesNotMatch(text, /hari/);
  assert.match(text, /\*Total estimasi: -\*/);
});
