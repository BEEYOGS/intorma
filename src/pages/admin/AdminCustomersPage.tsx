import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { AppLink } from '../../lib/router';
import { rupiah, tanggal, waHref } from '../../lib/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import type { CustomerSummary } from '../../lib/types';

export function AdminCustomersPage() {
  const { data, loading, error, reload } = useAdminData();
  const [query, setQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);

  const customers = data?.customers ?? [];
  const settings = data?.settings;

  useEffect(() => {
    if (!selectedCustomer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCustomer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCustomer]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => `${c.name} ${c.wa}`.toLowerCase().includes(q));
  }, [customers, query]);

  const kpis = useMemo(() => {
    const repeatCount = customers.filter((c) => c.orders >= 2).length;
    const totalSpent = customers.reduce((sum, c) => sum + c.spent, 0);
    const totalDue = customers.reduce((sum, c) => sum + c.due, 0);
    return {
      total: customers.length,
      repeatCount,
      totalSpent,
      totalDue,
    };
  }, [customers]);

  return (
    <AdminShell active="customers" title="Pelanggan">
      <div className="space-y-6">
        {/* KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-zinc-500">Total Pelanggan</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
              {kpis.total}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-zinc-500">Pelanggan Repeat (2+)</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
              {kpis.repeatCount}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-zinc-500">Total Belanja Lunas</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums truncate text-emerald-600 dark:text-emerald-400">
              {rupiah(kpis.totalSpent)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-zinc-500">Tagihan Tertunda</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums truncate text-amber-600 dark:text-amber-400">
              {rupiah(kpis.totalDue)}
            </p>
          </div>
        </section>

        {/* Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-zinc-500">
            Data agregat pelanggan otomatis disusun dari nomor WhatsApp setiap pesanan.
          </p>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau nomor WhatsApp..."
              className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
            />
          </div>
        </div>

        {/* Customers Table */}
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : error ? (
          <ErrorState description={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Belum ada pelanggan cocok"
            description="Pelanggan baru otomatis tercatat saat mereka membuat pesanan pertama."
          />
        ) : (
          <>
            {/* Mobile Customer Cards */}
            <div className="md:hidden space-y-3">
              {filtered.map((cust) => (
                <button
                  key={cust.wa}
                  type="button"
                  onClick={() => setSelectedCustomer(cust)}
                  className="w-full text-left rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 space-y-2.5 hover:border-zinc-300 dark:hover:border-zinc-700 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-zinc-950 dark:text-zinc-50 truncate">
                        {cust.name}
                      </p>
                      <p className="font-mono text-xs text-zinc-500">{cust.wa}</p>
                    </div>
                    {cust.orders >= 2 && (
                      <span className="shrink-0 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        Repeat
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-2.5 text-xs">
                    <div>
                      <p className="text-[11px] text-zinc-500">Belanja Lunas</p>
                      <p className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {rupiah(cust.spent)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-zinc-500">{cust.orders} order · Terakhir</p>
                      <p className="font-mono text-zinc-600 dark:text-zinc-400">
                        {tanggal(cust.last_at)}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Customer Table */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500">
                    <th className="py-3 px-4">Pelanggan</th>
                    <th className="py-3 px-4">WhatsApp</th>
                    <th className="py-3 px-4">Total Pesanan</th>
                    <th className="py-3 px-4">Belanja Lunas</th>
                    <th className="py-3 px-4">Belum Lunas</th>
                    <th className="py-3 px-4">Terakhir Order</th>
                    <th className="py-3 px-4 text-right">Riwayat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                  {filtered.map((cust) => (
                    <tr
                      key={cust.wa}
                      onClick={() => setSelectedCustomer(cust)}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-zinc-950 dark:text-zinc-50">{cust.name}</p>
                        {cust.orders >= 2 && (
                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                            Pelanggan repeat
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-zinc-700 dark:text-zinc-300">
                        {cust.wa}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-zinc-900 dark:text-zinc-100">
                        {cust.orders} ({cust.paid_orders} lunas)
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-zinc-900 dark:text-zinc-100">
                        {rupiah(cust.spent)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums">
                        {cust.due > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400">{rupiah(cust.due)}</span>
                        ) : (
                          <span className="text-zinc-400">Rp0</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-zinc-500">
                        {tanggal(cust.last_at)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Lihat →
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Customer History Drawer */}
      {selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCustomer(null);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 h-full overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  {selectedCustomer.name}
                </h2>
                <p className="font-mono text-xs text-zinc-500">{selectedCustomer.wa}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-md border border-zinc-200 dark:border-zinc-800 p-3">
                <span className="text-zinc-500">Total Belanja</span>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                  {rupiah(selectedCustomer.spent)}
                </p>
              </div>
              <div className="rounded-md border border-zinc-200 dark:border-zinc-800 p-3">
                <span className="text-zinc-500">Tagihan Aktif</span>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {rupiah(selectedCustomer.due)}
                </p>
              </div>
            </div>

            {settings && (
              <div className="mt-4">
                <a
                  href={waHref(
                    selectedCustomer.wa,
                    `Halo Kak ${selectedCustomer.name}, ini dari studio in.torma.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Hubungi via WhatsApp
                  <ExternalLink className="size-3" />
                </a>
              </div>
            )}

            <div className="mt-6 space-y-3">
              <h3 className="text-xs font-medium text-zinc-500">
                Riwayat Pesanan ({selectedCustomer.history.length})
              </h3>
              {selectedCustomer.history.map((o) => (
                <div
                  key={o.code}
                  className="rounded-md border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium text-zinc-950 dark:text-zinc-50">
                      {o.code}
                    </span>
                    <StatusBadge status={o.status} />
                  </div>
                  <p className="font-medium text-zinc-800 dark:text-zinc-200">{o.service_label}</p>
                  <div className="flex items-center justify-between text-zinc-500">
                    <span>{tanggal(o.created_at)}</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                      {rupiah(o.price)} · {o.paid ? 'Lunas' : 'Belum lunas'}
                    </span>
                  </div>
                  <div className="pt-1 flex items-center gap-3">
                    <AppLink
                      href={`/lacak/${o.code}`}
                      className="text-zinc-600 dark:text-zinc-400 hover:underline"
                    >
                      Lacak
                    </AppLink>
                    <AppLink
                      href={`/nota/${o.code}`}
                      className="text-zinc-600 dark:text-zinc-400 hover:underline"
                    >
                      Nota
                    </AppLink>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
