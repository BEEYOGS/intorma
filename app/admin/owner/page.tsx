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
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
            Owner executive view
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Ruang Pemilik in.torma
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Segarkan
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
          Memuat ringkasan eksekutif…
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Omzet Lunas
              </p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
                {rupiah(metrics.revenue)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                {metrics.paidCount} pesanan lunas
              </p>
            </div>
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Piutang / Sisa DP
              </p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[var(--v2-danger-fg)]">
                {rupiah(outstandingDp)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                {metrics.unpaidCount} belum lunas
              </p>
            </div>
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Pesanan Aktif
              </p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {metrics.activeCount + metrics.waitingCount}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                {metrics.waitingCount} menunggu · {metrics.activeCount} dikerjakan
              </p>
            </div>
            <div className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Rata-rata Order
              </p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(metrics.avgPrice)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
                Selesai {metrics.completionRate.toFixed(0)}%
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="oc-card space-y-4 p-5 lg:col-span-2">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">5 Layanan Terlaris</h2>
              {top.length === 0 ? (
                <p className="text-sm text-[var(--v2-text-faint)]">Belum ada data transaksi.</p>
              ) : (
                <div className="space-y-3">
                  {top.map((s) => (
                    <div key={s.serviceId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-[var(--v2-text-base)]">
                          {s.serviceName}{' '}
                          <span className="tabular-nums text-[var(--v2-text-faint)]">
                            ({s.orders} order)
                          </span>
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-[var(--v2-text-muted)]">
                          {rupiah(s.revenue)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-02)]">
                        <div
                          className="h-full rounded-[2px] bg-[var(--v2-bg-accent)]"
                          style={{
                            width: `${Math.max(4, Math.round((s.revenue / maxRevenue) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="oc-card space-y-3 p-5">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">Akses Cepat</h2>
              <div className="space-y-1.5">
                {shortcuts.map((s) => (
                  <Link
                    key={s.href}
                    href={s.href}
                    className="flex min-h-10 items-center justify-between rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-xs font-medium text-[var(--v2-text-base)] transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-layer-02)]"
                  >
                    <span>{s.label}</span>
                    <ArrowUpRight className="size-3.5 text-[var(--v2-text-faint)]" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </NextAdminShell>
  );
}
