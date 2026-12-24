/**
 * Radar SLA & deadline produksi (pure functions tanpa I/O).
 */
import type { Order } from './types';

export type SlaBucket = 'OVERDUE' | 'DUE_SOON' | 'ON_TRACK' | 'NO_DEADLINE';

export interface SlaItem {
  order: Order;
  bucket: SlaBucket;
  hoursRemaining: number | null;
}

export function classifyOrderSla(order: Order, nowMs = Date.now()): SlaItem {
  if (!order.deadline_at) {
    return { order, bucket: 'NO_DEADLINE', hoursRemaining: null };
  }
  const deadlineMs = new Date(order.deadline_at).getTime();
  if (!Number.isFinite(deadlineMs)) {
    return { order, bucket: 'NO_DEADLINE', hoursRemaining: null };
  }
  const hoursRemaining = Number(((deadlineMs - nowMs) / 3_600_000).toFixed(1));
  if (hoursRemaining < 0) return { order, bucket: 'OVERDUE', hoursRemaining };
  if (hoursRemaining <= 24) return { order, bucket: 'DUE_SOON', hoursRemaining };
  return { order, bucket: 'ON_TRACK', hoursRemaining };
}

export function buildSlaRadar(orders: readonly Order[], nowMs = Date.now()): {
  items: SlaItem[];
  counts: Record<SlaBucket, number>;
} {
  const rank: Record<SlaBucket, number> = {
    OVERDUE: 0,
    DUE_SOON: 1,
    ON_TRACK: 2,
    NO_DEADLINE: 3,
  };
  const active = orders.filter((o) => o.status !== 'selesai' && o.status !== 'batal');
  const items = active
    .map((o) => classifyOrderSla(o, nowMs))
    .sort(
      (a, b) =>
        rank[a.bucket] - rank[b.bucket] ||
        (a.hoursRemaining ?? Infinity) - (b.hoursRemaining ?? Infinity),
    );
  const counts: Record<SlaBucket, number> = {
    OVERDUE: 0,
    DUE_SOON: 0,
    ON_TRACK: 0,
    NO_DEADLINE: 0,
  };
  for (const item of items) counts[item.bucket] += 1;
  return { items, counts };
}
