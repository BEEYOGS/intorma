import React, { useMemo, useState } from 'react';
import { Download } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import {
  buildDailySeries,
  buildServiceBreakdown,
  buildStatusCounts,
  computeOrderMetrics,
  filterOrdersByRange,
  type RangeKey,
} from '../../lib/analytics';
import { rupiah, tanggal } from '../../lib/format';
import { buildCsv, downloadCsv, type CsvColumn } from '../../lib/export-csv';
import { STATUS_META, STATUSES } from '../../lib/status';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber';
import { AnimatedRupiah } from '../../components/ui/AnimatedRupiah';

export function AdminAnalyticsPage() {
  const { data, loading, error, reload } = useAdminData();
  const [range, setRange] = useState<RangeKey>('30');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const orders = data?.orders ?? [];
  const scopedOrders = useMemo(() => filterOrdersByRange(orders, range), [orders, range]);
  const metrics = useMemo(() => computeOrderMetrics(scopedOrders), [scopedOrders]);
  const daily = useMemo(() => buildDailySeries(scopedOrders, range), [scopedOrders, range]);
  const services = useMemo(() => buildServiceBreakdown(scopedOrders), [scopedOrders]);
  const statusCounts = useMemo(() => buildStatusCounts(scopedOrders), [scopedOrders]);

  const maxDailyRev = useMemo(
    () => Math.max(1, ...daily.map((d) => d.revenue), ...daily.map((d) => d.orders * 100_000)),
    [daily],
  );

  const handleExportCsv = () => {
    const columns: CsvColumn<(typeof scopedOrders)[number]>[] = [
      { header: 'Kode', value: (o) => o.code },
      { header: 'Tanggal', value: (o) => tanggal(o.created_at) },
      { header: 'Pemesan', value: (o) => o.name },
      { header: 'WhatsApp', value: (o) => o.wa },
      { header: 'Layanan', value: (o) => o.service_label },
      { header: 'Status', value: (o) => o.status },
      { header: 'Lunas', value: (o) => (o.paid ? 'Lunas' : 'Belum') },
      { header: 'Total (Rp)', value: (o) => o.price },
    ];
    downloadCsv(`intorma-laporan-${range}d.csv`, buildCsv(scopedOrders, columns));
  };

  return (
    <AdminShell
      active="analytics"
      title="Laporan & Analitik"
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-0.5">
            {(['7', '30', '90', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-[4px] px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  range === r
                    ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                {r === 'all' ? 'Semua' : `${r}H`}
              </button>
            ))}
          </div>
          <Button size="sm" variant="secondary" onClick={handleExportCsv}>
            <Download className="size-3.5" />
            <span>Ekspor CSV</span>
          </Button>
        </div>
      }
    >
      {loading && !data ? (
        <LoadingSkeleton rows={6} />
      ) : error ? (
        <ErrorState description={error} onRetry={reload} />
      ) : (
        <div className="space-y-8">
          {/* Metric Strip */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-border-base)] lg:grid-cols-4">
            <div className="bg-[var(--v2-bg-base)] p-5">
              <p className="text-xs text-[var(--v2-text-muted)]">Pendapatan Lunas</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                <AnimatedRupiah value={metrics.revenue} />
              </p>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">{metrics.paidCount} transaksi lunas</p>
            </div>
            <div className="bg-[var(--v2-bg-base)] p-5">
              <p className="text-xs text-[var(--v2-text-muted)]">Piutang Berjalan</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-warning-fg)]">
                <AnimatedRupiah value={metrics.unpaidAmount} />
              </p>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">{metrics.unpaidCount} belum dibayar</p>
            </div>
            <div className="bg-[var(--v2-bg-base)] p-5">
              <p className="text-xs text-[var(--v2-text-muted)]">Rata-rata Nilai Pesanan</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                <AnimatedRupiah value={metrics.avgPrice} />
              </p>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Dari {metrics.total} pesanan</p>
            </div>
            <div className="bg-[var(--v2-bg-base)] p-5">
              <p className="text-xs text-[var(--v2-text-muted)]">Tingkat Penyelesaian</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                <AnimatedNumber value={metrics.completionRate} suffix="%" />
              </p>
              <p className="mt-1 text-xs text-[var(--v2-text-muted)]">{metrics.doneCount} pesanan selesai</p>
            </div>
          </div>

          {/* Revenue Trend Chart */}
          <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">Tren Pendapatan Harian</h2>
                <p className="text-xs text-[var(--v2-text-muted)]">
                  Berdasarkan tanggal masuk pesanan yang berstatus lunas.
                </p>
              </div>
              <div className="inline-flex items-center font-mono text-xs tabular-nums text-[var(--v2-text-muted)] shrink-0">
                {hoverIdx != null && daily[hoverIdx] ? (
                  <span>
                    {daily[hoverIdx].label}: <strong className="text-[var(--v2-text-base)]">{rupiah(daily[hoverIdx].revenue)}</strong> ({daily[hoverIdx].orders} order)
                  </span>
                ) : (
                  <span className="text-[var(--v2-text-muted)]">Arahkan kursor ke batang grafik</span>
                )}
              </div>
            </div>

            <div className="h-52 flex items-end gap-1.5 pt-4">
              {daily.map((pt, i) => {
                const pct = Math.max(4, Math.round((pt.revenue / maxDailyRev) * 100));
                return (
                  <div
                    key={pt.day}
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="group relative flex-1 flex flex-col items-center justify-end h-full"
                  >
                    <div
                      className={`w-full rounded-t-[2px] transition-colors ${
                        pt.revenue > 0
                          ? 'bg-[var(--v2-bg-accent)] group-hover:bg-[var(--v2-text-accent)]'
                          : 'bg-[var(--v2-bg-layer-03)]'
                      }`}
                      style={{ height: `${pt.revenue > 0 ? pct : 4}%` }}
                      title={`${pt.label}: ${rupiah(pt.revenue)} (${pt.orders} pesanan)`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between font-mono text-[11px] text-[var(--v2-text-muted)] border-t border-[var(--v2-border-base)] pt-2">
              <span>{daily[0]?.label}</span>
              <span>{daily[daily.length - 1]?.label}</span>
            </div>
          </div>

          {/* Service Performance & Status Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6">
              <h2 className="font-display text-base font-semibold mb-4">Performa Layanan</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--v2-border-base)] text-xs text-[var(--v2-text-muted)]">
                      <th className="py-2 pr-4">Layanan</th>
                      <th className="py-2 px-4 text-right">Pesanan</th>
                      <th className="py-2 pl-4 text-right">Pendapatan Lunas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--v2-border-base)]">
                    {services.map((s) => (
                      <tr key={s.serviceId}>
                        <td className="py-3 pr-4 font-medium">{s.serviceName}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{s.orders}</td>
                        <td className="py-3 pl-4 text-right font-mono tabular-nums">
                          {rupiah(s.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 space-y-4">
              <h2 className="font-display text-base font-semibold">Distribusi Status</h2>
              <div className="space-y-3">
                {STATUSES.map((st) => {
                  const count = statusCounts[st] ?? 0;
                  const pct = scopedOrders.length
                    ? Math.round((count / scopedOrders.length) * 100)
                    : 0;
                  return (
                    <div key={st} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span>{STATUS_META[st].label}</span>
                        <span className="font-mono tabular-nums text-[var(--v2-text-muted)]">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-xs bg-[var(--v2-border-base)] overflow-hidden">
                        <div
                          className="h-full rounded-xs"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: STATUS_META[st].color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
