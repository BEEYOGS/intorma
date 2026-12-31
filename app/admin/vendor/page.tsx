'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Store } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { rupiah } from '../../../src/lib/format';
import type { PurchaseOrder, Supplier } from '../../../src/lib/types';

export default function AdminVendorPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/procurement', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        suppliers?: Supplier[];
        purchaseOrders?: PurchaseOrder[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal memuat vendor (${res.status}).`);
      setSuppliers(json.suppliers ?? []);
      setPos(json.purchaseOrders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <NextAdminShell title="Vendor & PO">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Daftar Vendor &amp; Pengadaan
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            {suppliers.length} vendor · {pos.length} purchase order tercatat.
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

      {loading ? (
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-sm text-[var(--v2-text-muted)]">
          Memuat data vendor…
        </p>
      ) : (
        <div className="space-y-5">
          {suppliers.length === 0 ? (
            <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-sm text-[var(--v2-text-faint)]">
              Belum ada data vendor terdaftar.
            </p>
          ) : (
            <section className="grid gap-3 sm:grid-cols-2">
              {suppliers.map((s) => (
                <article key={s.id} className="oc-card space-y-1.5 p-4">
                  <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--v2-text-base)]">
                    <Store className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
                    {s.name}
                  </p>
                  <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
                    {s.contact_name || '—'} · {s.wa || '—'}
                  </p>
                  <p className="text-xs tabular-nums text-[var(--v2-text-faint)]">
                    Bahan: {s.materials || '—'} · Lead time: {s.lead_days} hari
                  </p>
                </article>
              ))}
            </section>
          )}

          <section className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                <tr>
                  <th className="px-4 py-2.5">Kode PO</th>
                  <th className="px-4 py-2.5">Vendor</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-muted)]">
                {pos.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[var(--v2-text-faint)]">
                      Belum ada purchase order.
                    </td>
                  </tr>
                ) : (
                  pos.map((po) => (
                    <tr key={po.id} className="hover:bg-[var(--v2-row-hover)]">
                      <td className="px-4 py-2.5 font-mono font-medium tabular-nums text-[var(--v2-text-base)]">
                        {po.code}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--v2-text-muted)]">{po.supplier_name}</td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">
                          {po.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--v2-text-base)]">
                        {rupiah(Number(po.total ?? 0))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </NextAdminShell>
  );
}
