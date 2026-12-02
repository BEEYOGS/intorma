import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { AdminShell } from '../../layout/AdminShell';
import { useAdminData } from './useAdminData';
import {
  buildDailySeries,
  buildServiceBreakdown,
  buildStatusCounts,
  computeOrderMetrics,
  filterOrdersByRange,
  type RangeKey,
} from '../../../../lib/newui/analytics';
import { rupiah, tanggal } from '../../../../lib/newui/format';
import { STATUS_META, STATUSES } from '../../../../lib/newui/status';
import { Button } from '../../ui/Button';
import { ErrorState, LoadingSkeleton } from '../../ui/EmptyState';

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
    const header = ['Kode', 'Tanggal', 'Pemesan', 'WhatsApp', 'Layanan', 'Status', 'Lunas', 'Total'];
    const rows = scopedOrders.map((o) => [
      o.code,
      tanggal(o.created_at),
      `"${o.name.replace(/"/g, '""')}"`,
      o.wa,
      `"${o.service_label.replace(/"/g, '""')}"`,
      o.status,
      o.paid ? 'Lunas' : 'Belum',
      String(o.price ?? 0),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `intorma-laporan-${range}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell
      active="analytics"
      title="Laporan & Analitik"
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0.5">
            {(['7', '30', '90', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  range === r
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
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
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800 lg:grid-cols-4">
            <div className="bg-white dark:bg-zinc-950 p-5">
              <p className="text-xs text-zinc-500">Pendapatan Lunas</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {rupiah(metrics.revenue)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{metrics.paidCount} transaksi lunas</p>
            </div>
            <div className="bg-white dark:bg-zinc-950 p-5">
              <p className="text-xs text-zinc-500">Piutang Berjalan</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {rupiah(metrics.unpaidAmount)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{metrics.unpaidCount} belum dibayar</p>
            </div>
            <div className="bg-white dark:bg-zinc-950 p-5">
              <p className="text-xs text-zinc-500">Rata-rata Nilai Pesanan</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {rupiah(metrics.avgPrice)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">Dari {metrics.total} pesanan</p>
            </div>
            <div className="bg-white dark:bg-zinc-950 p-5">
              <p className="text-xs text-zinc-500">Tingkat Penyelesaian</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {metrics.completionRate}%
              </p>
              <p className="mt-1 text-xs text-zinc-500">{metrics.doneCount} pesanan selesai</p>
            </div>
          </div>

          {/* Revenue Trend Chart */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">Tren Pendapatan Harian</h2>
                <p className="text-xs text-zinc-500">
                  Berdasarkan tanggal masuk pesanan yang berstatus lunas.
                </p>
              </div>
              <div className="intorma-pill inline-flex items-center border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 px-3 py-1.5 font-mono text-xs text-zinc-700 dark:text-zinc-300 shrink-0">
                {hoverIdx != null && daily[hoverIdx] ? (
                  <span>
                    {daily[hoverIdx].label}: <strong>{rupiah(daily[hoverIdx].revenue)}</strong> ({daily[hoverIdx].orders} order)
                  </span>
                ) : (
                  <span className="text-zinc-400">Arahkan kursor ke batang grafik</span>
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
                      className={`w-full rounded-t transition-colors ${
                        pt.revenue > 0
                          ? 'bg-[#0070f3] group-hover:bg-[#3291ff]'
                          : 'bg-zinc-200 dark:bg-zinc-800'
                      }`}
                      style={{ height: `${pt.revenue > 0 ? pct : 4}%` }}
                      title={`${pt.label}: ${rupiah(pt.revenue)} (${pt.orders} pesanan)`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between font-mono text-2xs text-zinc-500 border-t border-zinc-200 dark:border-zinc-800 pt-2">
              <span>{daily[0]?.label}</span>
              <span>{daily[daily.length - 1]?.label}</span>
            </div>
          </div>

          {/* Service Performance & Status Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6">
              <h2 className="font-display text-base font-semibold mb-4">Performa Layanan</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                      <th className="py-2 pr-4">Layanan</th>
                      <th className="py-2 px-4 text-right">Pesanan</th>
                      <th className="py-2 pl-4 text-right">Pendapatan Lunas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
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

            <div className="lg:col-span-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 space-y-4">
              <h2 className="font-display text-base font-semibold">Distribusi Status</h2>
              <div className="space-y-3">
                {STATUSES.map((st) => {
                  const count = statusCounts[st] ?? 0;
                  const pct = scopedOrders.length
                    ? Math.round((count / scopedOrders.length) * 100)
                    : 0;
                  return (
                    <div key={st} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span>{STATUS_META[st].label}</span>
                        <span className="font-mono tabular-nums text-zinc-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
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

