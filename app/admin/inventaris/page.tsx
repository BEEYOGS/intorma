'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import type { InventoryItem } from '../../../src/lib/types';

export default function AdminInventarisPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/inventory', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as { items?: InventoryItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat inventaris (${res.status}).`);
      setItems(json.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const lowCount = useMemo(
    () => items.filter((item) => item.quantity <= item.minimum_quantity).length,
    [items],
  );

  return (
    <NextAdminShell title="Inventaris">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Stok Bahan &amp; Threshold
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            {items.length} item tercatat · {lowCount} perlu restok.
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

      <div className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
        <table className="w-full min-w-[560px] border-collapse text-left text-xs">
          <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            <tr>
              <th className="px-3.5 py-2.5">Bahan</th>
              <th className="px-3.5 py-2.5">Kategori</th>
              <th className="px-3.5 py-2.5">Stok</th>
              <th className="px-3.5 py-2.5">Minimum</th>
              <th className="px-3.5 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--v2-border-muted)]">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-3.5 py-6 text-center text-[var(--v2-text-muted)]">
                  Memuat stok bahan…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3.5 py-6 text-center text-[var(--v2-text-faint)]">
                  Belum ada data stok bahan.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const low = item.quantity <= item.minimum_quantity;
                return (
                  <tr key={item.id} className="hover:bg-[var(--v2-row-hover)]">
                    <td className="px-3.5 py-2.5 font-medium text-[var(--v2-text-base)]">{item.name}</td>
                    <td className="px-3.5 py-2.5 text-[var(--v2-text-muted)]">{item.category}</td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-[var(--v2-text-faint)]">
                      {item.minimum_quantity} {item.unit}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] ${
                          low
                            ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                            : 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                        }`}
                      >
                        {low ? 'Menipis' : 'Aman'}
                      </span>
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
