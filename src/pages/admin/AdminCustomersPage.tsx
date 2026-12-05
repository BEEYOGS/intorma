import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { AppLink } from '../../lib/router';
import { rupiah, tanggal, waHref } from '../../lib/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import type { CustomerSummary } from '../../lib/types';
import { BADGE_TONE_CLASS, evaluateCustomerBadges } from '../../lib/customer-badges';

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
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)]">
          <div className="bg-[var(--bg)] p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-[var(--text-muted)]">Total Pelanggan</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {kpis.total}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-[var(--text-muted)]">Pelanggan Repeat (2+)</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {kpis.repeatCount}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-[var(--text-muted)]">Total Belanja Lunas</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums truncate text-emerald-600 dark:text-emerald-400">
              {rupiah(kpis.totalSpent)}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-[var(--text-muted)]">Tagihan Tertunda</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums truncate text-amber-600 dark:text-amber-400">
              {rupiah(kpis.totalDue)}
            </p>
          </div>
        </section>

        {/* Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-muted)]">
            Data agregat pelanggan otomatis disusun dari nomor WhatsApp setiap pesanan.
          </p>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau nomor WhatsApp..."
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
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
                  className="w-full text-left rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2.5 hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                        {cust.name}
                      </p>
                      <p className="font-mono text-xs text-[var(--text-muted)]">{cust.wa}</p>
                    </div>
                    {cust.orders >= 2 && (
                      <span className="shrink-0 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        Repeat
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-2.5 text-xs">
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Belanja Lunas</p>
                      <p className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        {rupiah(cust.spent)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-[var(--text-muted)]">{cust.orders} order · Terakhir</p>
                      <p className="font-mono text-[var(--text-secondary)]">
                        {tanggal(cust.last_at)}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Customer Table */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] font-medium text-[var(--text-muted)]">
                    <th className="py-3 px-4">Pelanggan</th>
                    <th className="py-3 px-4">WhatsApp</th>
                    <th className="py-3 px-4">Total Pesanan</th>
                    <th className="py-3 px-4">Belanja Lunas</th>
                    <th className="py-3 px-4">Belum Lunas</th>
                    <th className="py-3 px-4">Terakhir Order</th>
                    <th className="py-3 px-4 text-right">Riwayat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-sm">
                  {filtered.map((cust) => (
                    <tr
                      key={cust.wa}
                      onClick={() => setSelectedCustomer(cust)}
                      className="hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--text-primary)]">{cust.name}</p>
                        {(() => {
                          const badges = evaluateCustomerBadges(cust);
                          if (badges.length > 0) {
                            return (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {badges.slice(0, 3).map((badge) => (
                                  <span
                                    key={badge.id}
                                    title={badge.reason}
                                    className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${BADGE_TONE_CLASS[badge.tone]}`}
                                  >
                                    {badge.label}
                                  </span>
                                ))}
                              </div>
                            );
                          }
                          return cust.orders >= 2 ? (
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                              Pelanggan repeat
                            </p>
                          ) : null;
                        })()}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-[var(--text-secondary)]">
                        {cust.wa}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-primary)]">
                        {cust.orders} ({cust.paid_orders} lunas)
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-primary)]">
                        {rupiah(cust.spent)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums">
                        {cust.due > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400">{rupiah(cust.due)}</span>
                        ) : (
                          <span className="text-[var(--text-muted)]">{rupiah(0)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-[var(--text-muted)]">
                        {tanggal(cust.last_at)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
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
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-[var(--bg)] border-l border-[var(--border)] h-full overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                  {selectedCustomer.name}
                </h2>
                <p className="font-mono text-xs text-[var(--text-muted)]">{selectedCustomer.wa}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--border)] text-xs">
              <div className="bg-[var(--bg-subtle)] p-3">
                <span className="text-[var(--text-muted)]">Total Belanja</span>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                  {rupiah(selectedCustomer.spent)}
                </p>
              </div>
              <div className="bg-[var(--bg-subtle)] p-3">
                <span className="text-[var(--text-muted)]">Tagihan Aktif</span>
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
              <h3 className="text-xs font-medium text-[var(--text-muted)]">
                Riwayat Pesanan ({selectedCustomer.history.length})
              </h3>
              <div className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                {selectedCustomer.history.map((o) => (
                  <div
                    key={o.code}
                    className="p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-[var(--text-primary)]">
                        {o.code}
                      </span>
                      <StatusBadge status={o.status} compact />
                    </div>
                    <p className="font-medium text-[var(--text-primary)]">{o.service_label}</p>
                    <div className="flex items-center justify-between text-[var(--text-muted)]">
                      <span>{tanggal(o.created_at)}</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {rupiah(o.price)} · {o.paid ? 'Lunas' : 'Belum lunas'}
                      </span>
                    </div>
                    <div className="pt-1 flex items-center gap-3">
                      <AppLink
                        href={`/lacak/${o.code}`}
                        className="text-[var(--text-secondary)] hover:underline"
                      >
                        Lacak
                      </AppLink>
                      <AppLink
                        href={`/nota/${o.code}`}
                        className="text-[var(--text-secondary)] hover:underline"
                      >
                        Nota
                      </AppLink>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
