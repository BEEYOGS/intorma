'use client';

import { useEffect, useState } from 'react';
import { Store } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import type { PurchaseOrder, Supplier } from '../../../src/lib/types';

export default function AdminVendorPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/procurement', {
      headers: { authorization: `Bearer ${getNextAdminToken()}` },
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as {
          suppliers?: Supplier[];
          purchaseOrders?: PurchaseOrder[];
          error?: string;
        };
        if (!res.ok) setError(json.error || 'Gagal memuat vendor.');
        else {
          setSuppliers(json.suppliers ?? []);
          setPos(json.purchaseOrders ?? []);
        }
      })
      .catch(() => setError('Gagal terhubung ke server.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <NextAdminShell title="Vendor & PO">
      <h1 className="text-2xl font-semibold tracking-tight">Daftar Vendor &amp; Pengadaan</h1>
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Memuat data vendor…</p>
      ) : (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2">
            {suppliers.map((s) => (
              <article key={s.id} className="card space-y-1.5 p-4">
                <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Store className="size-4 text-[var(--accent)]" aria-hidden="true" />
                  {s.name}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {s.contact_name || '-'} · {s.wa || '-'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Bahan: {s.materials || '-'} · Lead time: {s.lead_days} hari
                </p>
              </article>
            ))}
          </section>

          <section className="card overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2.5">Kode PO</th>
                  <th className="px-3 py-2.5">Vendor</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {pos.map((po) => (
                  <tr key={po.id}>
                    <td className="px-3 py-2.5 font-mono font-medium">{po.code}</td>
                    <td className="px-3 py-2.5">{po.supplier_name}</td>
                    <td className="px-3 py-2.5 uppercase font-mono text-[11px]">{po.status}</td>
                    <td className="px-3 py-2.5 font-mono">Rp{Number(po.total ?? 0).toLocaleString('id-ID')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </NextAdminShell>
  );
}
