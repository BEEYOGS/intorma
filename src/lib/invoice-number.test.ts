import test from 'node:test';
import assert from 'node:assert/strict';
import { formatInvoiceNumber, terbilangRupiah } from './invoice-number';

test('formatInvoiceNumber dan terbilangRupiah akurat', () => {
  assert.equal(formatInvoiceNumber(7, new Date('2026-12-24T00:00:00Z')), 'INV/INT/202612/0007');
  assert.equal(terbilangRupiah(0), 'Nol rupiah');
  assert.equal(terbilangRupiah(150000), 'Seratus lima puluh ribu rupiah');
  assert.equal(terbilangRupiah(1250000), 'Satu juta dua ratus lima puluh ribu rupiah');
});
