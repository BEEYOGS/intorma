import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRestockPlan,
  calculatePurchaseOrderTotal,
  collectIncomingPurchaseOrderLines,
  isPurchaseOrderStatus,
  normalizePurchaseOrderLines,
  normalizeSupplierInput,
  purchaseOrderStatusLabel,
  validatePurchaseOrderInput,
  validateSupplierInput,
} from './procurement';
import type { InventoryItem, PurchaseOrder } from './types';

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
    notes: 'Kirim pagi',
  });
  assert.match(validateSupplierInput({ ...raw, name: ' ' }) ?? '', /Nama pemasok/);
  assert.match(validateSupplierInput({ ...raw, wa: '123' }) ?? '', /WhatsApp/);
  assert.match(validateSupplierInput({ ...raw, email: 'bukan-email' }) ?? '', /email/);
  assert.match(validateSupplierInput({ ...raw, lead_days: -1 }) ?? '', /0 sampai 90/);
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
    lines: [{ item_id: 'item-1', item_name: 'Vinyl', unit: 'meter', quantity: 4, unit_cost: 45000 }],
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

test('exposes safe status helpers', () => {
  assert.equal(isPurchaseOrderStatus('dipesan'), true);
  assert.equal(isPurchaseOrderStatus('unknown'), false);
  assert.equal(purchaseOrderStatusLabel('diterima'), 'Diterima');
});
