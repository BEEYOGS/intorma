'use client';

import { useEffect, useMemo, useState } from 'react';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { computeOrderMetrics } from '../../../src/lib/analytics';
import { computePaymentBalance } from '../../../src/lib/dp-payment';
import { rupiah } from '../../../src/lib/format';
import type { Order } from '../../../src/lib/types';

export default function AdminAnalitikPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/dashboard', {
      headers: { authorization: `Bearer ${getNextAdminToken()}` },
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
        if (!res.ok) setError(json.error || 'Gagal memuat analitik.');
        else setOrders(json.orders ?? []);
      })
      .catch(() => setError('Gagal terhubung ke server.'))
      .finally(() => setLoading(false));
  }, []);

  const metrics = useMemo(() => computeOrderMetrics(orders), [orders]);
  const dpSummary = useMemo(() => {
    let dpCount = 0;
    let remainingTotal = 0;
    for (const order of orders) {
      if (order.status === 'batal') continue;
      const bal = computePaymentBalance({
        total: order.price,
        dpAmount: (order as { dp_amount?: number }).dp_amount ?? 0,
        paid: order.paid,
      });
      if (bal.state === 'DP_PAID') {
        dpCount += 1;
        remainingTotal += bal.remainingAmount;
      }
    }
    return { dpCount, remainingTotal };
  }, [orders]);

  return (
    <NextAdminShell title="Analitik">
      <h1 className="text-2xl font-semibold tracking-tight">Ringkasan Kas &amp; Piutang</h1>
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Menghitung metrik…</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-5">
            <p className="text-xs text-[var(--text-muted)]">Pendapatan Lunas</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[var(--success-fg)]">
              {rupiah(metrics.revenue)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{metrics.paidCount} transaksi</p>
          </div>
          <div className="card p-5">
            <p className="text-xs text-[var(--text-muted)]">Piutang Berjalan</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[var(--warning-fg)]">
              {rupiah(metrics.unpaidAmount)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{metrics.unpaidCount} belum lunas</p>
          </div>
          <div className="card p-5">
            <p className="text-xs text-[var(--text-muted)]">Total Pesanan</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{metrics.total}</p>
          </div>
          <div className="card p-5">
            <p className="text-xs text-[var(--text-muted)]">Rata-rata Nilai Order</p>
            <p className="mt-1 font-mono text-2xl font-semibold">{rupiah(metrics.avgOrderValue)}</p>
          </div>
          <div className="card p-5 sm:col-span-2">
            <p className="text-xs text-[var(--text-muted)]">Piutang DP Berjalan</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent)]">
              {rupiah(dpSummary.remainingTotal)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{dpSummary.dpCount} order berstatus DP</p>
          </div>
        </div>
      )}
    </NextAdminShell>
  );
}
