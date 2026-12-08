import test from 'node:test';
import assert from 'node:assert/strict';
import { auditServicePricing, parsePriceNoteMinimum } from './pricing';
import { INITIAL_SERVICES } from './catalog-data';
import type { Service, ServiceOptionGroup } from './types';

function makeService(overrides: Partial<Service> = {}): Service {
  return {
    id: 'svc-uji',
    name: 'Layanan Uji',
    blurb: '',
    category: 'print',
    pricing_model: 'per_unit',
    unit_label: 'pcs',
    price_from: 5_000,
    min_price: 0,
    min_qty: 1,
    max_qty: 1_000,
    round_to: 0,
    min_area_m2: 1,
    requires_file: false,
    days: 2,
    sort: 1,
    active: true,
    price_note: '',
    option_groups: [],
    ...overrides,
  };
}

function makeGroup(overrides: Partial<ServiceOptionGroup> = {}): ServiceOptionGroup {
  return {
    code: 'bahan',
    label: 'Bahan',
    select_type: 'single',
    required: true,
    options: [
      { code: 'standar', label: 'Standar', price_delta: 0, delta_basis: 'unit', active: true, is_default: true },
    ],
    ...overrides,
  };
}

test('parsePriceNoteMinimum membaca angka minimum dari catatan harga', () => {
  assert.deepEqual(parsePriceNoteMinimum('Minimum cetak 100 lembar per desain'), { qty: 100, unit: 'lembar' });
  assert.deepEqual(parsePriceNoteMinimum('Minimal 1 m², dibulatkan ke Rp1.000'), { qty: 1, unit: 'm²' });
  assert.deepEqual(parsePriceNoteMinimum('minimum cetak 1.000 pcs'), { qty: 1000, unit: 'pcs' });
  assert.equal(parsePriceNoteMinimum('Harga sudah termasuk ongkir'), null);
  assert.equal(parsePriceNoteMinimum(''), null);
  assert.equal(parsePriceNoteMinimum(null), null);
});

test('layanan tanpa masalah tidak menghasilkan temuan', () => {
  assert.deepEqual(auditServicePricing([makeService()]), []);
});

test('catatan minimum yang berbeda dari min_qty dilaporkan sebagai catatan', () => {
  const warnings = auditServicePricing([
    makeService({ id: 'stiker', name: 'Stiker Label', min_qty: 1, price_note: 'Minimum cetak 100 lembar' }),
  ]);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].code, 'min_qty_note_mismatch');
  assert.equal(warnings[0].level, 'warn');
  assert.equal(warnings[0].service_id, 'stiker');

  const aligned = auditServicePricing([
    makeService({ id: 'stiker', name: 'Stiker Label', min_qty: 100, price_note: 'Minimum cetak 100 lembar' }),
  ]);
  assert.deepEqual(aligned, []);
});

test('harga minimum di bawah tagihan terendah tidak akan pernah berlaku', () => {
  const warnings = auditServicePricing([
    makeService({ price_from: 5_000, min_price: 3_000 }),
  ]);
  assert.ok(warnings.some((w) => w.code === 'min_price_below_rate' && w.level === 'warn'));
});

test('pembulatan yang bukan kelipatan Rp100 dicatat', () => {
  const warnings = auditServicePricing([makeService({ round_to: 250 })]);
  assert.ok(warnings.some((w) => w.code === 'round_to_odd'));
  assert.equal(auditServicePricing([makeService({ round_to: 1000 })]).length, 0);
});

test('min_qty dan max_qty yang bertentangan dianggap error', () => {
  const warnings = auditServicePricing([makeService({ min_qty: 0, max_qty: 0 })]);
  const codes = warnings.map((w) => w.code);
  assert.ok(codes.includes('min_qty_invalid'));
  assert.ok(codes.includes('max_qty_invalid'));
  assert.ok(warnings.every((w) => w.level === 'error'));
});

test('grup opsi tanpa opsi aktif dan kode ganda dianggap error', () => {
  const emptyGroup = auditServicePricing([
    makeService({
      option_groups: [
        makeGroup({
          options: [
            { code: 'standar', label: 'Standar', price_delta: 0, delta_basis: 'unit', active: false, is_default: true },
          ],
        }),
      ],
    }),
  ]);
  assert.ok(emptyGroup.some((w) => w.code === 'group_empty' && w.level === 'error'));

  const duplicate = auditServicePricing([
    makeService({
      option_groups: [
        makeGroup({
          options: [
            { code: 'standar', label: 'Standar', price_delta: 0, delta_basis: 'unit', active: true, is_default: true },
            { code: 'standar', label: 'Standar 2', price_delta: 1_000, delta_basis: 'unit', active: true, is_default: false },
          ],
        }),
      ],
    }),
  ]);
  assert.ok(duplicate.some((w) => w.code === 'option_duplicate' && w.level === 'error'));
});

test('grup jumlah tanpa tarif dan tanpa kuota gratis dicatat', () => {
  const warnings = auditServicePricing([
    makeService({
      option_groups: [
        makeGroup({
          code: 'mata-ayam',
          label: 'Mata Ayam',
          select_type: 'count',
          required: false,
          options: [
            { code: 'pcs', label: 'pcs', price_delta: 0, delta_basis: 'unit', free_qty: 0, active: true, is_default: true },
          ],
        }),
      ],
    }),
  ]);
  assert.ok(warnings.some((w) => w.code === 'count_rate_zero' && w.level === 'warn'));
});

test('katalog awal tidak memiliki konfigurasi harga yang error', () => {
  const warnings = auditServicePricing(INITIAL_SERVICES);
  const errors = warnings.filter((w) => w.level === 'error');
  assert.deepEqual(errors, []);
});
