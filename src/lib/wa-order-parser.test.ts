import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWaOrderText } from './wa-order-parser.ts';

test('parseWaOrderText membaca format pesanan WhatsApp multi-baris', () => {
  const parsed = parseWaOrderText([
    'Nama: Budi Santoso',
    'WA: 0896-1760-7952',
    'Layanan: Spanduk Flexi 340g',
    'Ukuran: 300x100 cm',
    'Qty: 3 pcs',
    'Catatan: Mata ayam 6 titik',
  ].join('\n'));
  assert.equal(parsed.name, 'Budi Santoso');
  assert.equal(parsed.wa, '6289617607952');
  assert.equal(parsed.service, 'Spanduk Flexi 340g');
  assert.equal(parsed.size, '300x100 cm');
  assert.equal(parsed.qty, 3);
  assert.equal(parsed.note, 'Mata ayam 6 titik');
});
