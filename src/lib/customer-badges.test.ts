import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BADGE_TONE_CLASS,
  badgeSummary,
  evaluateCustomerBadges,
  primaryBadge,
  type BadgeCustomerInput,
} from './customer-badges';
import type { Order, OrderStatus } from './types';

const order = (status: OrderStatus) => ({ status }) as Order;

const customer = (
  orders: number,
  spent: number,
  statuses: OrderStatus[] = [],
): BadgeCustomerInput => ({
  orders,
  spent,
  history: statuses.map(order),
});

test('pelanggan dengan satu pesanan mendapat badge baru', () => {
  const badges = evaluateCustomerBadges(customer(1, 150_000));
  assert.deepEqual(badges.map((badge) => badge.id), ['BARU']);
  assert.equal(badges[0].tone, 'neutral');
});

test('lima pesanan menaikkan badge langganan tanpa badge baru', () => {
  const badges = evaluateCustomerBadges(customer(5, 900_000));
  assert.deepEqual(badges.map((badge) => badge.id), ['LANGGANAN']);
  assert.equal(badges[0].tone, 'emerald');
});

test('belanja lunas di atas ambang memberi badge VIP', () => {
  const badges = evaluateCustomerBadges(customer(2, 5_000_000));
  assert.deepEqual(badges.map((badge) => badge.id), ['VIP']);
  assert.match(badges[0].reason, /5\.000\.000/);
});

test('pembatalan berulang mendahulukan badge perhatian', () => {
  const badges = evaluateCustomerBadges(customer(6, 6_000_000, ['batal', 'batal', 'selesai']));
  assert.deepEqual(badges.map((badge) => badge.id), ['PERHATIAN', 'VIP', 'LANGGANAN']);
  assert.equal(primaryBadge(customer(6, 6_000_000, ['batal', 'batal']))?.id, 'PERHATIAN');
});

test('rasio pembatalan tinggi juga memicu perhatian', () => {
  const badges = evaluateCustomerBadges(customer(4, 100_000, ['batal', 'batal', 'selesai']));
  assert.ok(badges.some((badge) => badge.id === 'PERHATIAN'));
});

test('satu pembatalan dari banyak pesanan tidak dianggap masalah', () => {
  const badges = evaluateCustomerBadges(customer(10, 1_000_000, ['batal']));
  assert.equal(badges.some((badge) => badge.id === 'PERHATIAN'), false);
});

test('pelanggan tanpa pesanan tetap mendapat badge baru', () => {
  const badges = evaluateCustomerBadges(customer(0, 0));
  assert.deepEqual(badges.map((badge) => badge.id), ['BARU']);
});

test('ringkasan badge aman untuk daftar kosong', () => {
  assert.equal(badgeSummary([]), 'Pelanggan tanpa badge khusus.');
  assert.equal(
    badgeSummary(evaluateCustomerBadges(customer(5, 6_000_000))),
    'VIP / Corporate · Langganan',
  );
});

test('semua tone badge punya kelas tampilan', () => {
  const tones = new Set(
    evaluateCustomerBadges(customer(6, 6_000_000, ['batal', 'batal'])).map((badge) => badge.tone),
  );
  for (const tone of tones) assert.ok(BADGE_TONE_CLASS[tone].includes('border-'));
});
