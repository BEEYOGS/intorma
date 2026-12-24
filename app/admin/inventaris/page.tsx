'use client';

import { useEffect, useState } from 'react';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import type { InventoryItem } from '../../../src/lib/types';

export default function AdminInventarisPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/inventory', {
      headers: { authorization: `Bearer ${getNextAdminToken()}` },
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as { items?: InventoryItem[]; error?: string };
        if (!res.ok) setError(json.error || 'Gagal memuat inventaris.');
        else setItems(json.items ?? []);
      })
      .catch(() => setError('Gagal terhubung ke server.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <NextAdminShell title="Inventaris">
      <h1 className="text-2xl font-semibold tracking-tight">Stok Bahan &amp; Threshold</h1>
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Memuat stok bahan…</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-xs">
            <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2.5">Bahan</th>
                <th className="px-3 py-2.5">Kategori</th>
                <th className="px-3 py-2.5">Stok</th>
                <th className="px-3 py-2.5">Minimum</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {items.map((item) => {
                const low = item.quantity <= item.minimum_quantity;
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5 font-medium">{item.name}</td>
                    <td className="px-3 py-2.5">{item.category}</td>
                    <td className="px-3 py-2.5 font-mono">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                      {item.minimum_quantity} {item.unit}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={low ? 'font-semibold text-[var(--danger-fg)]' : 'text-[var(--success-fg)]'}>
                        {low ? 'Menipis' : 'Aman'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </NextAdminShell>
  );
}
