import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCustomerProfile, isOrderOwnedBy, parseCustomerQuery } from './customer';
import type { Order } from './types';

function makeOrder(patch: Partial<Order> & { code: string; name: string; wa: string }): Order {
  return {
    id: 1,
    service_id: 'logo',
    service_label: 'Desain Logo',
    category: 'design',
    brief: '',
    file_link: '',
    qty: null,
    width_cm: null,
    height_cm: null,
    unit_label: 'paket',
    unit_rate: null,
    subtotal: null,
    discount_amount: 0,
    promo_code: '',
    price: 150000,
    paid: false,
    payment_status: 'none',
    status: 'menunggu',
    deadline_at: null,
    admin_note: '',
    snapshot: null,
    created_at: '2026-01-01T03:00:00.000Z',
    updated_at: '2026-01-01T03:00:00.000Z',
    ...patch,
  } as Order;
}

const ORDERS: Order[] = [
  makeOrder({
    id: 1,
    code: 'INT-011226001',
    name: 'Budi Santoso',
    wa: '6281234567890',
    created_at: '2025-12-01T03:00:00.000Z',
  }),
  makeOrder({
    id: 2,
    code: 'INT-021226002',
    name: 'Budi Santoso',
    wa: '081234567890',
    status: 'selesai',
    created_at: '2026-01-02T03:00:00.000Z',
  }),
  makeOrder({
    id: 3,
    code: 'INT-030126003',
    name: 'Siti Rahma',
    wa: '6289876543210',
    created_at: '2026-01-03T03:00:00.000Z',
  }),
];

test('parseCustomerQuery mengenali kode, nomor WA, dan nama', () => {
  assert.equal(parseCustomerQuery('int-011226001').kind, 'code');
  assert.equal(parseCustomerQuery('0812-3456-7890').kind, 'wa');
  assert.equal(parseCustomerQuery('+62 812 3456 7890').kind, 'wa');
  assert.equal(parseCustomerQuery('Budi Santoso').kind, 'nama');
  assert.equal(parseCustomerQuery(' ').kind, 'none');
});

test('isOrderOwnedBy hanya cocok dengan nomor WA pemesan (format apa pun)', () => {
  assert.equal(isOrderOwnedBy(ORDERS[0], '081234567890'), true);
  assert.equal(isOrderOwnedBy(ORDERS[0], '+62 812 3456 7890'), true);
  assert.equal(isOrderOwnedBy(ORDERS[0], '1234567890'), false);
  assert.equal(isOrderOwnedBy(ORDERS[2], '0812-3456-7890'), false);
  assert.equal(isOrderOwnedBy(ORDERS[0], ''), false);
});

test('buildCustomerProfile merangkum jumlah pesanan dan nama terakhir', () => {
  const profile = buildCustomerProfile(ORDERS.slice(0, 2), { name: 'Budi S.' });
  assert.equal(profile?.name, 'Budi S.');
  assert.equal(profile?.wa, '6281234567890');
  assert.equal(profile?.orders, 2);
  assert.equal(profile?.first_at, '2025-12-01T03:00:00.000Z');
  assert.equal(profile?.last_at, '2026-01-02T03:00:00.000Z');
  assert.equal(buildCustomerProfile([]), null);
});
