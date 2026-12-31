'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { computeOrderMetrics } from '../../../src/lib/analytics';
import { computePaymentBalance } from '../../../src/lib/dp-payment';
import { rupiah } from '../../../src/lib/format';
import type { Order } from '../../../src/lib/types';

export default function AdminAnalitikPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat analitik (${res.status}).`);
      setOrders(json.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => computeOrderMetrics(orders), [orders]);
  const dpSummary = useMemo(() => {
    let dpCount = 0;
    let remainingTotal = 0;
    for (const order of orders) {
      if (order.status === 'batal') continue;
      const bal = computePaymentBalance({
        total: order.price,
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
    return Array.from(agg.entries()).map(([category, v]) => ({
      category,
      ...v,
      ratePct: Math.round((rateMap[category] ?? 0.45) * 100),
    }));
  }, [orders]);

  return (
    <NextAdminShell title="Analitik">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Ringkasan Kas &amp; Piutang
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            {orders.length} pesanan · pendapatan lunas, piutang berjalan, dan estimasi margin kasar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
        >
          <span>{error}</span>
          {unauthorized && (
            <Link
              href="/admin/login"
              className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
            >
              Masuk Admin
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-sm text-[var(--v2-text-muted)]">
          Menghitung metrik…
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Pendapatan Lunas
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
                {rupiah(metrics.revenue)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                {metrics.paidCount} transaksi
              </p>
            </div>
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Piutang Berjalan
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-warning-fg)]">
                {rupiah(metrics.unpaidAmount)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                {metrics.unpaidCount} belum lunas
              </p>
            </div>
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Total Pesanan
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {metrics.total}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                Selesai {metrics.completionRate.toFixed(0)}%
              </p>
            </div>
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Rata-rata Nilai Order
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(metrics.avgPrice)}
              </p>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Seluruh order bernominal</p>
            </div>
            <div className="oc-card p-4 sm:col-span-2">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Piutang DP Berjalan
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(dpSummary.remainingTotal)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                {dpSummary.dpCount} order berstatus DP
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
            <div className="border-b-[0.5px] border-[var(--v2-border-muted)] px-4 py-3">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                Estimasi Margin Kasar per Kategori
              </h2>
              <p className="text-[11px] text-[var(--v2-text-muted)]">
                Acuan estimasi default: Cetak 40%, Desain 75%, Lainnya 50% (dihitung dari order lunas).
              </p>
            </div>
            <table className="w-full min-w-[460px] border-collapse text-left text-xs">
              <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                <tr>
                  <th className="px-4 py-2.5">Kategori</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Omzet Lunas</th>
                  <th className="px-4 py-2.5">Est. Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-muted)]">
                {categoryMargins.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[var(--v2-text-faint)]">
                      Belum ada order lunas untuk dihitung marginnya.
                    </td>
                  </tr>
                ) : (
                  categoryMargins.map((row) => (
                    <tr key={row.category} className="hover:bg-[var(--v2-row-hover)]">
                      <td className="px-4 py-2.5 font-medium uppercase text-[var(--v2-text-base)]">
                        {row.category}{' '}
                        <span className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                          ({row.ratePct}%)
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{row.count}</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{rupiah(row.revenue)}</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-[var(--v2-success-fg)]">
                        {rupiah(row.estMargin)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </NextAdminShell>
  );
}
