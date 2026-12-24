'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { NextAdminShell, getNextAdminToken } from '../_components/NextAdminShell';
import { rupiah, tanggalJam } from '../../src/lib/format';
import type { Order } from '../../src/lib/types';

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [payFilter, setPayFilter] = useState('semua');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) {
        setError(json.error || 'Gagal memuat pesanan.');
        return;
      }
      setOrders(json.orders ?? []);
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'semua' && o.status !== statusFilter) return false;
      if (payFilter === 'lunas' && !o.paid) return false;
      if (payFilter === 'belum' && o.paid) return false;
      if (q) {
        const hay = `${o.code} ${o.name} ${o.service_label} ${o.workflow.designer}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, query, statusFilter, payFilter]);

  const downloadSpk = async (code: string) => {
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/spk.pdf`, {
      headers: { authorization: `Bearer ${getNextAdminToken()}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SPK-${code}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <NextAdminShell title="Pesanan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Pesanan &amp; SPK</h1>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="size-3.5" /> Muat ulang
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari kode, nama, layanan, desainer…"
          className="min-h-11 min-w-[200px] flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        >
          <option value="semua">Semua status</option>
          <option value="menunggu">Menunggu</option>
          <option value="dikerjakan">Dikerjakan</option>
          <option value="revisi">Revisi</option>
          <option value="selesai">Selesai</option>
          <option value="batal">Batal</option>
        </select>
        <select
          value={payFilter}
          onChange={(e) => setPayFilter(e.target.value)}
          className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        >
          <option value="semua">Semua bayar</option>
          <option value="lunas">Lunas</option>
          <option value="belum">Belum bayar</option>
        </select>
      </div>

      {error && <p className="text-sm text-[var(--danger-fg)]">{error}</p>}

      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Memuat pesanan…</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2.5">Kode</th>
                <th className="px-3 py-2.5">Pelanggan</th>
                <th className="px-3 py-2.5">Layanan</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Bayar</th>
                <th className="px-3 py-2.5">Total</th>
                <th className="px-3 py-2.5">SPK PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.map((o) => (
                <tr key={o.code}>
                  <td className="px-3 py-2.5 font-mono font-medium">{o.code}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{o.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{tanggalJam(o.created_at)}</p>
                  </td>
                  <td className="px-3 py-2.5">{o.service_label}</td>
                  <td className="px-3 py-2.5 uppercase font-mono text-[11px]">{o.status}</td>
                  <td className="px-3 py-2.5">
                    <span className={o.paid ? 'text-[var(--success-fg)]' : 'text-[var(--warning-fg)]'}>
                      {o.paid ? 'Lunas' : 'Belum'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono">{o.price != null ? rupiah(o.price) : '-'}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => void downloadSpk(o.code)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-[11px] font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
                    >
                      <Download className="size-3" /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NextAdminShell>
  );
}
