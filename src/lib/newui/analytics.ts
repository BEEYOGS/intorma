import type { CustomerSummary, Order, OrderStatus } from './types';

export type RangeKey = '7' | '30' | '90' | 'all';

export interface OrderMetrics {
  total: number;
  paidCount: number;
  revenue: number;
  unpaidCount: number;
  unpaidAmount: number;
  doneCount: number;
  cancelledCount: number;
  waitingCount: number;
  activeCount: number;
  avgPrice: number;
  completionRate: number;
}

export interface DailyPoint {
  day: string;
  label: string;
  orders: number;
  revenue: number;
}

export interface ServicePerformance {
  serviceId: string;
  serviceName: string;
  orders: number;
  revenue: number;
}

export function filterOrdersByRange(orders: readonly Order[], range: RangeKey, now = new Date()): Order[] {
  if (range === 'all') return [...orders];
  const days = Number(range);
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - days);
  cutoff.setHours(0, 0, 0, 0);
  return orders.filter((o) => new Date(o.created_at).getTime() >= cutoff.getTime());
}

export function computeOrderMetrics(orders: readonly Order[]): OrderMetrics {
  let paidCount = 0;
  let revenue = 0;
  let unpaidCount = 0;
  let unpaidAmount = 0;
  let doneCount = 0;
  let cancelledCount = 0;
  let waitingCount = 0;
  let activeCount = 0;
  let pricedSum = 0;
  let pricedCount = 0;

  for (const o of orders) {
    if (o.status === 'selesai') doneCount += 1;
    if (o.status === 'batal') cancelledCount += 1;
    if (o.status === 'menunggu') waitingCount += 1;
    if (o.status === 'dikerjakan' || o.status === 'revisi') activeCount += 1;

    if (o.price != null) {
      pricedSum += o.price;
      pricedCount += 1;
      if (o.paid) {
        paidCount += 1;
        revenue += o.price;
      } else if (o.status !== 'batal') {
        unpaidCount += 1;
        unpaidAmount += o.price;
      }
    }
  }

  const total = orders.length;
  const nonCancelled = total - cancelledCount;
  const completionRate = nonCancelled > 0 ? Math.round((doneCount / nonCancelled) * 100) : 0;

  return {
    total,
    paidCount,
    revenue,
    unpaidCount,
    unpaidAmount,
    doneCount,
    cancelledCount,
    waitingCount,
    activeCount,
    avgPrice: pricedCount > 0 ? Math.round(pricedSum / pricedCount) : 0,
    completionRate,
  };
}

export function buildDailySeries(orders: readonly Order[], range: RangeKey, now = new Date()): DailyPoint[] {
  const days = range === 'all' ? 30 : Math.min(30, Number(range));
  const map = new Map<string, { orders: number; revenue: number }>();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    map.set(key, { orders: 0, revenue: 0 });
  }

  for (const o of orders) {
    const key = new Date(o.created_at).toISOString().slice(0, 10);
    const bucket = map.get(key);
    if (bucket) {
      bucket.orders += 1;
      if (o.paid && o.price != null) {
        bucket.revenue += o.price;
      }
    }
  }

  return Array.from(map.entries()).map(([day, val]) => {
    const d = new Date(day + 'T00:00:00');
    const label = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    return {
      day,
      label,
      orders: val.orders,
      revenue: val.revenue,
    };
  });
}

export function buildServiceBreakdown(orders: readonly Order[]): ServicePerformance[] {
  const map = new Map<string, ServicePerformance>();
  for (const o of orders) {
    if (o.status === 'batal') continue;
    const key = o.service_id || o.service_label;
    const existing = map.get(key) ?? {
      serviceId: key,
      serviceName: o.service_label || 'Layanan Custom',
      orders: 0,
      revenue: 0,
    };
    existing.orders += 1;
    if (o.price != null && o.paid) {
      existing.revenue += o.price;
    }
    map.set(key, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue || b.orders - a.orders);
}

export function buildStatusCounts(orders: readonly Order[]): Record<OrderStatus, number> {
  const counts: Record<OrderStatus, number> = {
    menunggu: 0,
    dikerjakan: 0,
    revisi: 0,
    selesai: 0,
    batal: 0,
  };
  for (const o of orders) {
    counts[o.status] = (counts[o.status] ?? 0) + 1;
  }
  return counts;
}

export function buildCustomerSummaries(orders: readonly Order[]): CustomerSummary[] {
  const byWa = new Map<string, CustomerSummary>();
  const sorted = [...orders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  for (const order of sorted) {
    const key = order.wa || `anon-${order.name}`;
    const existing = byWa.get(key);
    const price = Number(order.price ?? 0);
    if (!existing) {
      byWa.set(key, {
        wa: order.wa,
        name: order.name,
        orders: 1,
        paid_orders: order.paid ? 1 : 0,
        spent: order.paid ? price : 0,
        due: !order.paid && order.status !== 'batal' ? price : 0,
        last_at: order.created_at,
        first_at: order.created_at,
        history: [order],
      });
    } else {
      existing.orders += 1;
      if (order.paid) {
        existing.paid_orders += 1;
        existing.spent += price;
      } else if (order.status !== 'batal') {
        existing.due += price;
      }
      if (new Date(order.created_at).getTime() < new Date(existing.first_at).getTime()) {
        existing.first_at = order.created_at;
      }
      existing.history.push(order);
    }
  }

  return Array.from(byWa.values()).sort(
    (a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime(),
  );
}
