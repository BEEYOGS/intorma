'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { buildServiceBreakdown, computeOrderMetrics } from '../../../src/lib/analytics';
import { computePaymentBalance } from '../../../src/lib/dp-payment';
import { rupiah } from '../../../src/lib/format';
import type { Order } from '../../../src/lib/types';

export default function AdminOwnerPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setOrders(json.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan pemilik.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => computeOrderMetrics(orders), [orders]);
  const top = useMemo(() => buildServiceBreakdown(orders).slice(0, 5), [orders]);
  const outstandingDp = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'batal' && o.price != null)
        .reduce(
          (sum, o) => sum + computePaymentBalance({ total: o.price, paid: o.paid }).remainingAmount,
          0,
        ),
    [orders],
  );
  const maxRevenue = Math.max(1, ...top.map((s) => s.revenue));

  const shortcuts = [
    { href: '/admin/studio', label: 'Antrean SPK & Studio' },
    { href: '/admin/pembayaran', label: 'Verifikasi Pembayaran & DP' },
    { href: '/admin/analitik', label: 'Analitik & Margin' },
    { href: '/admin/sistem', label: 'Sistem, Audit & Backup' },
  ];

  return (
    <NextAdminShell title="Ruang Pemilik">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Owner executive view
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Ruang Pemilik in.torma</h1>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Segarkan
        </button>
      </div>

      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            Omzet Lunas
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--success-fg)]">
            {rupiah(metrics.revenue)}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">{metrics.paidCount} pesanan lunas</p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            Piutang / Sisa DP
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--danger-fg)]">
            {rupiah(outstandingDp)}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">{metrics.unpaidCount} belum lunas</p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            Pesanan Aktif
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{metrics.activeCount + metrics.waitingCount}</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {metrics.waitingCount} menunggu · {metrics.activeCount} dikerjakan
          </p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            Rata-rata Order
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{rupiah(metrics.avgPrice)}</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Selesai {metrics.completionRate.toFixed(0)}%
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card space-y-4 p-5 lg:col-span-2">
          <h2 className="text-base font-semibold">5 Layanan Terlaris</h2>
          {top.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Belum ada data transaksi.</p>
          ) : (
            <div className="space-y-3">
              {top.map((s) => (
                <div key={s.serviceId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {s.serviceName}{' '}
                      <span className="text-[var(--text-muted)]">({s.orders} order)</span>
                    </span>
                    <span className="font-mono tabular-nums">{rupiah(s.revenue)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${Math.max(4, Math.round((s.revenue / maxRevenue) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="text-base font-semibold">Akses Cepat</h2>
          <div className="space-y-2">
            {shortcuts.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="flex min-h-11 items-center justify-between rounded-md border border-[var(--border)] px-3 text-sm font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--surface-hover)]"
              >
                <span>{s.label}</span>
                <ArrowUpRight className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
