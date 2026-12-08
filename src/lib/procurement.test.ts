import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRestockPlan,
  calculatePurchaseOrderTotal,
  calculateReceivedPurchaseOrderTotal,
  collectIncomingPurchaseOrderLines,
  isPurchaseOrderStatus,
  normalizePurchaseOrderLines,
  normalizePurchaseOrderReceipts,
  normalizeSupplierInput,
  buildSupplierPerformance,
  purchaseOrderOverdueDays,
  purchaseOrderProgress,
  purchaseOrderStatusLabel,
  remainingPurchaseOrderQuantity,
  summarizeSupplierPerformance,
  validatePurchaseOrderInput,
  validateSupplierInput,
} from './procurement';
import type { InventoryItem, PurchaseOrder, Supplier } from './types';

const item = (patch: Partial<InventoryItem>): InventoryItem => ({
  id: 'item-1',
  name: 'Vinyl reflectif',
  category: 'media',
  unit: 'meter',
  quantity: 0,
  minimum_quantity: 10,
  active: true,
  updated_at: '2026-03-01T00:00:00.000Z',
  ...patch,
});

test('validates and normalizes supplier contact data', () => {
  const raw = {
    name: '  CV Sinar Media  ',
    contact_name: ' Rani ',
    wa: '0812-3456-7890',
    email: ' ORDER@sinar.id ',
    lead_days: '3',
    address: 'Jl. Merdeka 10',
    materials: '  Flexi 340, vinyl reflectif  ',
    shop_url: ' https://tokopedia.com/sinarmedia ',
    notes: 'Kirim pagi',
  };
  assert.equal(validateSupplierInput(raw), null);
  assert.deepEqual(normalizeSupplierInput(raw), {
    name: 'CV Sinar Media',
    contact_name: 'Rani',
    wa: '6281234567890',
    email: 'order@sinar.id',
    lead_days: 3,
    address: 'Jl. Merdeka 10',
    materials: 'Flexi 340, vinyl reflectif',
    shop_url: 'https://tokopedia.com/sinarmedia',
    notes: 'Kirim pagi',
  });
  assert.match(validateSupplierInput({ ...raw, name: ' ' }) ?? '', /Nama pemasok/);
  assert.match(validateSupplierInput({ ...raw, wa: '123' }) ?? '', /WhatsApp/);
  assert.match(validateSupplierInput({ ...raw, email: 'bukan-email' }) ?? '', /email/);
  assert.match(validateSupplierInput({ ...raw, lead_days: -1 }) ?? '', /0 sampai 90/);
  assert.match(validateSupplierInput({ ...raw, shop_url: 'bukan url' }) ?? '', /toko online/i);
});

test('normalizes purchase order lines from active inventory only', () => {
  const items = [item({}), item({ id: 'item-2', name: 'Tinta UV', unit: 'liter', active: false })];
  const valid = normalizePurchaseOrderLines([
    { item_id: 'item-1', quantity: '2.5004', unit_cost: '45000.4' },
  ], items);
  assert.equal(valid.error, null);
  assert.deepEqual(valid.lines, [{
    item_id: 'item-1',
    item_name: 'Vinyl reflectif',
    unit: 'meter',
    quantity: 2.5,
    received_quantity: 0,
    unit_cost: 45000,
  }]);

  assert.match(normalizePurchaseOrderLines([], items).error ?? '', /minimal satu/);
  assert.match(normalizePurchaseOrderLines([{ item_id: 'item-2', quantity: 1, unit_cost: 0 }], items).error ?? '', /tidak aktif/);
  assert.match(normalizePurchaseOrderLines([{ item_id: 'item-1', quantity: 0, unit_cost: 0 }], items).error ?? '', /lebih dari nol/);
  assert.match(normalizePurchaseOrderLines([
    { item_id: 'item-1', quantity: 1, unit_cost: 0 },
    { item_id: 'item-1', quantity: 2, unit_cost: 0 },
  ], items).error ?? '', /lebih dari sekali/);
});

test('validates PO headers and totals line amounts', () => {
  assert.equal(validatePurchaseOrderInput({ supplier_id: 'sup-1', expected_at: '2026-04-10', note: '' }), null);
  assert.match(validatePurchaseOrderInput({ supplier_id: '', expected_at: '', note: '' }) ?? '', /Pilih pemasok/);
  assert.match(validatePurchaseOrderInput({ supplier_id: 'sup-1', expected_at: '2026-02-31', note: '' }) ?? '', /Tanggal/);
  assert.equal(calculatePurchaseOrderTotal([
    { quantity: 2.5, unit_cost: 45000 },
    { quantity: 1, unit_cost: 9000 },
  ]), 121500);
});

test('builds restock suggestions while deducting open purchase orders', () => {
  const items = [
    item({}),
    item({ id: 'item-2', name: 'Kertas art paper', quantity: 6, minimum_quantity: 5 }),
    item({ id: 'item-3', name: 'Lakban', quantity: 4, minimum_quantity: 5 }),
    item({ id: 'item-4', name: 'Bahan nonaktif', quantity: 0, minimum_quantity: 5, active: false }),
    item({ id: 'item-5', name: 'Tanpa minimum', quantity: 0, minimum_quantity: 0 }),
  ];
  const plan = buildRestockPlan(items, [{ item_id: 'item-1', quantity: 12 }]);
  assert.deepEqual(plan.map((entry) => ({
    id: entry.item.id,
    suggested: entry.suggested_quantity,
    urgency: entry.urgency,
    incoming: entry.incoming_quantity,
  })), [
    { id: 'item-3', suggested: 6, urgency: 'menipis', incoming: 0 },
  ]);
});

test('collects incoming lines only from open purchase orders', () => {
  const order = (status: PurchaseOrder['status']): PurchaseOrder => ({
    id: `po-${status}`,
    code: `PO-${status}`,
    supplier_id: 'sup-1',
    supplier_name: 'CV Sinar Media',
    status,
    expected_at: null,
    note: '',
    lines: [{ item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 4, received_quantity: 0, unit_cost: 45000 }],
    total: 180000,
    created_by: 'admin',
    received_at: null,
    received_by: null,
    created_at: '2026-03-01T00:00:00.000Z',
    updated_at: '2026-03-01T00:00:00.000Z',
  });
  assert.deepEqual(collectIncomingPurchaseOrderLines([
    order('draft'),
    order('dipesan'),
    order('diterima'),
    order('dibatalkan'),
  ]), [
    { item_id: 'item-1', quantity: 4 },
    { item_id: 'item-1', quantity: 4 },
  ]);
});

test('tracks remaining quantities and partial receiving progress', () => {
  const line = { item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 10, received_quantity: 3, unit_cost: 45000 };
  assert.equal(remainingPurchaseOrderQuantity(line), 7);
  assert.deepEqual(purchaseOrderProgress({ lines: [line, {
    item_id: 'item-2', item_name: 'Kertas', unit: 'lembar', quantity: 5, received_quantity: 5, unit_cost: 2000,
  }] }), {
    ordered: 15,
    received: 8,
    remaining: 7,
    lines_total: 2,
    lines_complete: 1,
    percent: 65,
    complete: false,
    partial: true,
  });
  assert.equal(calculateReceivedPurchaseOrderTotal([line]), 135000);
});

test('validates progressive receipts against remaining PO quantities', () => {
  const order: Pick<PurchaseOrder, 'lines'> = {
    lines: [
      { item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 10, received_quantity: 3, unit_cost: 45000 },
      { item_id: 'item-2', item_name: 'Kertas', unit: 'lembar', quantity: 5, received_quantity: 5, unit_cost: 2000 },
    ],
  };
  assert.deepEqual(normalizePurchaseOrderReceipts(order, undefined), {
    receipts: [{ item_id: 'item-1', quantity: 7 }],
    error: null,
  });
  assert.deepEqual(normalizePurchaseOrderReceipts(order, [
    { item_id: 'item-1', quantity: '2.5004' },
  ]), {
    receipts: [{ item_id: 'item-1', quantity: 2.5 }],
    error: null,
  });
  assert.match(normalizePurchaseOrderReceipts(order, []).error ?? '', /minimal satu/);
  assert.match(normalizePurchaseOrderReceipts(order, [{ item_id: 'unknown', quantity: 1 }]).error ?? '', /tidak termasuk/);
  assert.match(normalizePurchaseOrderReceipts(order, [{ item_id: 'item-1', quantity: 8 }]).error ?? '', /melebihi sisa/);
  assert.match(normalizePurchaseOrderReceipts(order, [{ item_id: 'item-1', quantity: 0 }]).error ?? '', /lebih dari nol/);
  assert.match(normalizePurchaseOrderReceipts(order, [
    { item_id: 'item-1', quantity: 1 },
    { item_id: 'item-1', quantity: 2 },
  ]).error ?? '', /lebih dari sekali/);
  assert.match(normalizePurchaseOrderReceipts({ lines: [order.lines[1]] }, []).error ?? '', /minimal satu/);
});

test('open incoming quantities use only the unreceived remainder', () => {
  const makeOrder = (status: PurchaseOrder['status'], received: number): PurchaseOrder => ({
    id: `po-${status}`,
    code: `PO-${status}`,
    supplier_id: 'sup-1',
    supplier_name: 'CV Sinar Media',
    status,
    expected_at: null,
    note: '',
    lines: [{ item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 10, received_quantity: received, unit_cost: 45000 }],
    total: 450000,
    created_by: 'admin',
    received_at: null,
    received_by: null,
    created_at: '2026-03-01T00:00:00.000Z',
    updated_at: '2026-03-01T00:00:00.000Z',
  });
  assert.deepEqual(collectIncomingPurchaseOrderLines([
    makeOrder('draft', 0),
    makeOrder('dipesan', 3),
    makeOrder('diterima', 10),
    makeOrder('dibatalkan', 2),
  ]), [
    { item_id: 'item-1', quantity: 10 },
    { item_id: 'item-1', quantity: 7 },
  ]);
  const plan = buildRestockPlan([item({ quantity: 0, minimum_quantity: 5 })], [
    { item_id: 'item-1', quantity: 3 },
  ]);
  assert.equal(plan[0]?.suggested_quantity, 7);
  assert.equal(plan[0]?.incoming_quantity, 3);
});

test('exposes safe status helpers', () => {
  assert.equal(isPurchaseOrderStatus('dipesan'), true);
  assert.equal(isPurchaseOrderStatus('unknown'), false);
  assert.equal(purchaseOrderStatusLabel('diterima'), 'Diterima');
});

test('menghitung keandalan pemasok dari PO diterima dan berjalan', () => {
  const supplier = {
    id: 'sup-1', name: 'CV Sinar Media', contact_name: '', wa: '', email: '', address: '',
    lead_days: 3, notes: '', active: true, created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
  } as Supplier;
  const order = (patch: Partial<PurchaseOrder>): PurchaseOrder => ({
    id: 'po', code: 'PO-1', supplier_id: 'sup-1', supplier_name: 'CV Sinar Media', status: 'diterima',
    expected_at: '2026-03-10', note: '', total: 100_000, created_by: 'admin', received_at: null, received_by: null,
    created_at: '2026-03-01T00:00:00.000Z', updated_at: '2026-03-01T00:00:00.000Z',
    lines: [{ item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 10, received_quantity: 10, unit_cost: 10_000 }],
    ...patch,
  });
  const orders = [
    order({ id: 'on-time', received_at: '2026-03-10T09:00:00.000Z' }),
    order({ id: 'late', received_at: '2026-03-13T09:00:00.000Z', created_at: '2026-03-02T00:00:00.000Z' }),
    order({ id: 'open-late', status: 'dipesan', expected_at: '2026-03-05', lines: [{ item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 4, received_quantity: 0, unit_cost: 5_000 }], total: 20_000 }),
    order({ id: 'cancelled', status: 'dibatalkan', lines: [{ item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 10, received_quantity: 0, unit_cost: 10_000 }] }),
    order({ id: 'other', supplier_id: 'sup-2', received_at: '2026-03-01T00:00:00.000Z' }),
  ];
  const now = new Date('2026-03-08T12:00:00');

  assert.equal(purchaseOrderOverdueDays(orders[2], now), 3);
  assert.equal(purchaseOrderOverdueDays(orders[0], now), null);

  const [perf] = buildSupplierPerformance([supplier], orders, now);
  assert.equal(perf.po_total, 4);
  assert.equal(perf.completed_orders, 2);
  assert.equal(perf.open_orders, 1);
  assert.equal(perf.overdue_orders, 1);
  assert.equal(perf.cancelled_orders, 1);
  assert.equal(perf.open_value, 20_000);
  assert.equal(perf.received_value, 200_000);
  assert.equal(perf.scheduled_orders, 2);
  assert.equal(perf.on_time_orders, 1);
  assert.equal(perf.on_time_percent, 50);
  assert.equal(perf.lead_time_orders, 2);
  assert.equal(perf.avg_lead_days, 10.4);
  assert.equal(perf.last_order_at, '2026-03-02T00:00:00.000Z');
  assert.equal(perf.last_received_at, '2026-03-13T09:00:00.000Z');

  const summary = summarizeSupplierPerformance([perf]);
  assert.equal(summary.suppliers, 1);
  assert.equal(summary.active_suppliers, 1);
  assert.equal(summary.on_time_percent, 50);
  assert.equal(summary.avg_lead_days, 10.4);
  assert.equal(summary.open_value, 20_000);
});

test('pemasok tanpa PO selesai tidak punya persentase tepat waktu', () => {
  const supplier = { id: 'sup-9', name: 'Baru', active: false } as Supplier;
  const [perf] = buildSupplierPerformance([supplier], [], new Date('2026-03-08T12:00:00'));
  assert.equal(perf.po_total, 0);
  assert.equal(perf.on_time_percent, null);
  assert.equal(perf.avg_lead_days, null);
  assert.equal(summarizeSupplierPerformance([perf]).active_suppliers, 0);
});
