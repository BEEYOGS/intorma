import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReorderHref, buildReorderSelection } from './reorder';
import { emptyQcRecord } from './qc';
import { emptyWorkflow } from './workflow';
import type { Order, QuoteSnapshot, Service } from './types';

function makeService(overrides: Partial<Service> = {}): Service {
  return {
    id: 'svc-test',
    name: 'Layanan Uji',
    blurb: 'Layanan untuk pengujian.',
    category: 'print',
    pricing_model: 'per_unit',
    unit_label: 'pcs',
    price_from: 10_000,
    min_price: 10_000,
    min_qty: 1,
    max_qty: 10_000,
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

function makeOrder(snapshot: QuoteSnapshot | null, overrides: Partial<Order> = {}): Order {
  return {
    id: 1,
    code: 'INT-011226001',
    service_id: 'svc-test',
    service_label: 'Layanan Uji',
    category: 'print',
    name: 'Pelanggan',
    wa: '628123456789',
    brief: '',
    file_link: '',
    qty: 12,
    width_cm: null,
    height_cm: null,
    unit_label: 'pcs',
    unit_rate: 10_000,
    subtotal: 120_000,
    discount_amount: 0,
    promo_code: '',
    price: 120_000,
    paid: true,
    payment_status: 'approved',
    status: 'selesai',
    deadline_at: null,
    qc: emptyQcRecord('tidak_wajib'),
    workflow: emptyWorkflow('INT-011226001', { design_stage: 'tidak_wajib' }),
    admin_note: '',
    snapshot,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-03T10:00:00.000Z',
    ...overrides,
  };
}

function snapshot(options: QuoteSnapshot['options']): QuoteSnapshot {
  return {
    version: 1,
    mode: 'per_unit',
    summary: 'Layanan Uji',
    qty: 12,
    unit: 'pcs',
    width_cm: null,
    height_cm: null,
    area_m2: null,
    rate: 10_000,
    base_amount: 120_000,
    lines: [],
    options,
    subtotal: 120_000,
    min_adjustment: 0,
    rounding_adjustment: 0,
    total: 120_000,
  };
}

test('reorder memulihkan opsi single, multi, dan count dari snapshot', () => {
  const service = makeService({
    option_groups: [
      {
        code: 'finishing',
        label: 'Finishing',
        select_type: 'single',
        required: true,
        options: [
          { code: 'doff', label: 'Laminasi doff', price_delta: 0, delta_basis: 'unit', is_default: true },
          { code: 'glossy', label: 'Laminasi glossy', price_delta: 2_000, delta_basis: 'unit' },
        ],
      },
      {
        code: 'tambahan',
        label: 'Tambahan',
        select_type: 'multi',
        required: false,
        options: [
          { code: 'mata-ayam', label: 'Mata ayam', price_delta: 2_000, delta_basis: 'unit' },
          { code: 'talang', label: 'Talang', price_delta: 1_000, delta_basis: 'unit' },
        ],
      },
      {
        code: 'jumlah',
        label: 'Jumlah',
        select_type: 'count',
        required: false,
        options: [{ code: 'pcs', label: 'Pcs', price_delta: 0, delta_basis: 'unit' }],
      },
    ],
  });
  const order = makeOrder(
    snapshot([
      { group: 'finishing', group_label: 'Finishing', code: 'glossy', label: 'Laminasi glossy', amount: 24_000 },
      { group: 'tambahan', group_label: 'Tambahan', code: 'mata-ayam', label: 'Mata ayam', amount: 0 },
      { group: 'jumlah', group_label: 'Jumlah', code: 'pcs', label: '12 pcs', amount: 0 },
    ]),
  );

  assert.deepEqual(buildReorderSelection(service, order), {
    finishing: ['glossy'],
    tambahan: ['mata-ayam'],
    jumlah: ['12'],
  });
});

test('reorder memulihkan rincian ukuran grup breakdown', () => {
  const service = makeService({
    option_groups: [
      {
        code: 'ukuran',
        label: 'Ukuran',
        select_type: 'breakdown',
        required: true,
        options: [
          { code: 's', label: 'S', price_delta: 0, delta_basis: 'unit' },
          { code: 'm', label: 'M', price_delta: 5_000, delta_basis: 'unit' },
          { code: 'l', label: 'L', price_delta: 10_000, delta_basis: 'unit' },
        ],
      },
    ],
  });
  const order = makeOrder(
    snapshot([
      { group: 'ukuran', group_label: 'Ukuran', code: 's', label: 'S (3 pcs)', amount: 0 },
      { group: 'ukuran', group_label: 'Ukuran', code: 'l', label: 'L (1 pcs)', amount: 10_000 },
    ]),
    { qty: 4 },
  );

  assert.deepEqual(buildReorderSelection(service, order), { ukuran: ['s:3', 'l:1'] });
});

test('reorder tanpa snapshot memakai pilihan default layanan', () => {
  const service = makeService({
    option_groups: [
      {
        code: 'bahan',
        label: 'Bahan',
        select_type: 'single',
        required: true,
        options: [
          { code: 'flexi', label: 'Flexi', price_delta: 0, delta_basis: 'unit', is_default: true },
          { code: 'vinyl', label: 'Vinyl', price_delta: 5_000, delta_basis: 'unit' },
        ],
      },
    ],
  });

  assert.deepEqual(buildReorderSelection(service, makeOrder(null)), { bahan: ['flexi'] });
});

test('buildReorderHref membawa qty, ukuran area, dan opsi terpilih', () => {
  const service = makeService({
    pricing_model: 'area',
    unit_label: 'm\u00b2',
    option_groups: [
      {
        code: 'bahan',
        label: 'Bahan',
        select_type: 'single',
        required: true,
        options: [{ code: 'flexi', label: 'Flexi', price_delta: 0, delta_basis: 'unit', is_default: true }],
      },
    ],
  });
  const order = makeOrder(
    snapshot([{ group: 'bahan', group_label: 'Bahan', code: 'flexi', label: 'Flexi', amount: 0 }]),
    { qty: 3, width_cm: 300, height_cm: 100 },
  );
  const url = new URL(buildReorderHref(service, order), 'https://intorma.test');

  assert.equal(url.pathname, '/order');
  assert.equal(url.searchParams.get('layanan'), service.id);
  assert.equal(url.searchParams.get('w'), '300');
  assert.equal(url.searchParams.get('h'), '100');
  assert.deepEqual(JSON.parse(url.searchParams.get('sel') || '{}'), { bahan: ['flexi'] });
});
