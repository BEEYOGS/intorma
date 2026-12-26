import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, RotateCw, Search, X } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { AppLink } from '../../lib/router';
import { rupiah, tanggal, waHref, normalizeWA } from '../../lib/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import type { CustomerSummary } from '../../lib/types';
import { BADGE_TONE_CLASS, evaluateCustomerBadges } from '../../lib/customer-badges';
import { buildReorderHref } from '../../lib/reorder';

export function AdminCustomersPage() {
  const { data, loading, error, reload } = useAdminData();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);

  const customers = data?.customers ?? [];
  const services = data?.services ?? [];
  const settings = data?.settings;

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!selectedCustomer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCustomer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCustomer]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => `${c.name} ${c.wa}`.toLowerCase().includes(q));
  }, [customers, debouncedQuery]);

  const visible = useMemo(() => {
    if (showAll || filtered.length <= 20) return filtered;
    return filtered.slice(0, 20);
  }, [filtered, showAll]);

  const duplicates = useMemo(() => {
    const groups = new Map<string, CustomerSummary[]>();
    for (const c of customers) {
      const key = normalizeWA(c.wa) || c.wa;
      if (!key) continue;
      const list = groups.get(key) ?? [];
      list.push(c);
      groups.set(key, list);
    }
    return [...groups.entries()].filter(([, list]) => list.length > 1);
  }, [customers]);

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

  const reorderLinkFor = (order: CustomerSummary['history'][number]) => {
    if (!settings?.reorderEnabled) return null;
    const service = services.find((s) => s.id === order.service_id);
    return service ? buildReorderHref(service, order) : null;
  };

  return (
    <AdminShell active="customers" title="Pelanggan">
      <div className="space-y-6">
        {/* KPI Strip (Geist × Nyx × in.torma rounded-bl-none) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--border)] dark:bg-white/[0.08]">
          <div className="bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Total Pelanggan</p>
            <p className="mt-1.5 font-display text-2xl sm:text-3xl font-medium tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
              {kpis.total}
            </p>
          </div>
          <div className="bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Pelanggan Repeat (2+)</p>
            <p className="mt-1.5 font-display text-2xl sm:text-3xl font-medium tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
              {kpis.repeatCount}
            </p>
          </div>
          <div className="bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Total Belanja Lunas</p>
            <p className="mt-1.5 font-display text-xl sm:text-2xl font-medium tracking-[-0.03em] tabular-nums truncate text-[var(--success-fg)]">
              {rupiah(kpis.totalSpent)}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-[var(--text-muted)]">Tagihan Tertunda</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums truncate text-[var(--warning-fg)]">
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
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            />
          </div>
        </div>

        {/* Duplikat nomor WA */}
        {duplicates.length > 0 && (
          <div className="rounded-md border border-[var(--warning-fg)]/40 bg-[var(--warning-fg)]/5 p-3 text-xs text-[var(--text-secondary)]">
            <p className="font-medium text-[var(--warning-fg)]">
              Peringatan: {duplicates.length} nomor WhatsApp terdeteksi duplikat.
            </p>
            <ul className="mt-1.5 space-y-0.5">
              {duplicates.slice(0, 5).map(([wa, list]) => (
                <li key={wa} className="font-mono">
                  {wa} — {list.map((c) => c.name).join(', ')}
                </li>
              ))}
            </ul>
          </div>
        )}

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
              {visible.map((cust) => (
                <button
                  key={cust.wa}
                  type="button"
                  onClick={() => setSelectedCustomer(cust)}
                  className="w-full text-left rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 space-y-2.5 hover:border-[var(--accent)]/60 cursor-pointer transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                        {cust.name}
                      </p>
                      <p className="font-mono text-xs text-[var(--text-muted)]">{cust.wa}</p>
                    </div>
                    {cust.orders >= 2 && (
                      <span className="shrink-0 font-mono text-[11px] font-medium text-[var(--success-fg)]">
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
            <div className="hidden md:block overflow-x-auto rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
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
                  {visible.map((cust) => (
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
                            <p className="text-[11px] text-[var(--success-fg)]">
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
                          <span className="text-[var(--warning-fg)]">{rupiah(cust.due)}</span>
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
            {filtered.length > 20 && !showAll && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Tampilkan semua ({filtered.length})
                </button>
              </div>
            )}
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
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--warning-fg)]">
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
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--success-fg)] hover:underline"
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
                      {reorderLinkFor(o) && (
                        <AppLink
                          href={reorderLinkFor(o)!}
                          className="text-[var(--text-secondary)] hover:underline inline-flex items-center gap-1"
                        >
                          <RotateCw className="size-3" />
                          Pesan Lagi
                        </AppLink>
                      )}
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
