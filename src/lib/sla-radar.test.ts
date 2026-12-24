import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSlaRadar } from './sla-radar';
import type { Order } from './types';

function makeOrder(code: string, status: Order['status'], deadline_at: string | null): Order {
  return { code, status, deadline_at } as unknown as Order;
}

test('buildSlaRadar mengelompokkan OVERDUE, DUE_SOON, ON_TRACK, dan mengabaikan selesai/batal', () => {
  const now = Date.parse('2026-12-24T12:00:00.000Z');
  const orders = [
    makeOrder('INT-1', 'dikerjakan', '2026-12-24T08:00:00.000Z'), // -4h -> OVERDUE
    makeOrder('INT-2', 'menunggu', '2026-12-25T06:00:00.000Z'), // +18h -> DUE_SOON
    makeOrder('INT-3', 'dikerjakan', '2026-12-27T12:00:00.000Z'), // +72h -> ON_TRACK
    makeOrder('INT-4', 'menunggu', null), // NO_DEADLINE
    makeOrder('INT-5', 'selesai', '2026-12-20T00:00:00.000Z'), // ignored
    makeOrder('INT-6', 'batal', '2026-12-20T00:00:00.000Z'), // ignored
  ];

  const radar = buildSlaRadar(orders, now);
  assert.deepEqual(radar.counts, {
    OVERDUE: 1,
    DUE_SOON: 1,
    ON_TRACK: 1,
    NO_DEADLINE: 1,
  });
  assert.deepEqual(
    radar.items.map((i) => i.order.code),
    ['INT-1', 'INT-2', 'INT-3', 'INT-4'],
  );
});
