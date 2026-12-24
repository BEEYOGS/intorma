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

  const categoryMargins = useMemo(() => {
    const rateMap: Record<string, number> = { print: 0.4, design: 0.75, other: 0.5 };
    const agg = new Map<string, { revenue: number; estMargin: number; count: number }>();
    for (const o of orders) {
      if (!o.paid || o.status === 'batal' || !o.price) continue;
      const cat = o.category || 'other';
      const prev = agg.get(cat) ?? { revenue: 0, estMargin: 0, count: 0 };
      const rate = rateMap[cat] ?? 0.45;
      agg.set(cat, {
        revenue: prev.revenue + o.price,
        estMargin: prev.estMargin + Math.round(o.price * rate),
        count: prev.count + 1,
      });
    }
    return Array.from(agg.entries()).map(([category, v]) => ({ category, ...v, ratePct: Math.round((rateMap[category] ?? 0.45) * 100) }));
  }, [orders]);

  return (
    <NextAdminShell title="Analitik">
      <h1 className="text-2xl font-semibold tracking-tight">Ringkasan Kas &amp; Piutang</h1>
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Menghitung metrik…</p>
      ) : (
        <>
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
        {categoryMargins.length > 0 && (
          <div className="card overflow-x-auto">
            <div className="border-b border-[var(--border)] px-4 py-3">
              <h2 className="text-sm font-semibold">Estimasi Margin Kasar per Kategori</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Acuan estimasi default: Cetak 40%, Desain 75%, Lainnya 50% (dihitung dari order lunas).
              </p>
            </div>
            <table className="w-full min-w-[420px] border-collapse text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2">Kategori</th>
                  <th className="px-4 py-2">Order</th>
                  <th className="px-4 py-2">Omzet Lunas</th>
                  <th className="px-4 py-2">Est. Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {categoryMargins.map((row) => (
                  <tr key={row.category}>
                    <td className="px-4 py-2.5 font-medium uppercase">{row.category} ({row.ratePct}%)</td>
                    <td className="px-4 py-2.5 font-mono">{row.count}</td>
                    <td className="px-4 py-2.5 font-mono">{rupiah(row.revenue)}</td>
                    <td className="px-4 py-2.5 font-mono text-[var(--success-fg)]">{rupiah(row.estMargin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </>
      )}
    </NextAdminShell>
  );
}
