'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Search } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { formatWaDisplay, rupiah, tanggalJam } from '../../../src/lib/format';
import type { CustomerSummary } from '../../../src/lib/types';

function badgeOf(c: CustomerSummary): 'NEW' | 'REPEAT' | 'VIP' {
  if (c.orders >= 5 || c.spent >= 2_000_000) return 'VIP';
  if (c.orders >= 2) return 'REPEAT';
  return 'NEW';
}

export default function AdminPelangganPage() {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [badgeFilter, setBadgeFilter] = useState('semua');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/customers', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        customers?: CustomerSummary[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setCustomers(json.customers ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pelanggan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (badgeFilter !== 'semua' && badgeOf(c) !== badgeFilter) return false;
      if (q && !`${c.name} ${c.wa}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [customers, query, badgeFilter]);

  return (
    <NextAdminShell title="Pelanggan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">CRM Pelanggan</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {customers.length} pelanggan unik · segmentasi otomatis NEW / REPEAT / VIP.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau nomor WhatsApp…"
            className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-sm"
          />
        </div>
        <Select
          aria-label="Filter segmen"
          value={badgeFilter}
          onChange={(e) => setBadgeFilter(e.target.value)}
          className="w-40"
        >
          <option value="semua">Semua segmen</option>
          <option value="VIP">VIP</option>
          <option value="REPEAT">REPEAT</option>
          <option value="NEW">NEW</option>
        </Select>
      </div>

      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2.5">Pelanggan</th>
              <th className="px-3 py-2.5">Segmen</th>
              <th className="px-3 py-2.5">Pesanan</th>
              <th className="px-3 py-2.5">Total Belanja</th>
              <th className="px-3 py-2.5">Tunggakan</th>
              <th className="px-3 py-2.5">Terakhir</th>
              <th className="px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-[var(--text-muted)]">
                  Memuat data pelanggan…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-[var(--text-muted)]">
                  Tidak ada pelanggan yang cocok.
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const badge = badgeOf(c);
                return (
                  <tr key={c.wa}>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[var(--text-primary)]">{c.name}</p>
                      <p className="font-mono text-[10px] text-[var(--text-muted)]">
                        {formatWaDisplay(c.wa)}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                          badge === 'VIP'
                            ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                            : badge === 'REPEAT'
                              ? 'border-[var(--success)]/40 bg-[var(--success)]/15 text-[var(--success-fg)]'
                              : 'border-[var(--border)] text-[var(--text-muted)]'
                        }`}
                      >
                        {badge}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">{c.orders}</td>
                    <td className="px-3 py-2.5 tabular-nums">{rupiah(c.spent)}</td>
                    <td className="px-3 py-2.5 tabular-nums text-[var(--danger-fg)]">
                      {c.due > 0 ? rupiah(c.due) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-muted)]">
                      {tanggalJam(c.last_at)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Link
                        href="/admin/pesan"
                        className="inline-flex min-h-8 items-center rounded-md border border-[var(--border)] px-2.5 text-[11px] font-medium hover:bg-[var(--surface-hover)]"
                      >
                        Chat
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </NextAdminShell>
  );
}
