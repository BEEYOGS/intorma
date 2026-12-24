'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { computePaymentBalance } from '../../../src/lib/dp-payment';
import { rupiah, tanggalJam } from '../../../src/lib/format';
import type { Order } from '../../../src/lib/types';

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

export default function AdminPembayaranPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('semua');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders() });
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setOrders(json.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pembayaran.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const enriched = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'batal' && o.price != null)
        .map((o) => ({
          order: o,
          balance: computePaymentBalance({ total: o.price, paid: o.paid }),
        })),
    [orders],
  );

  const totals = useMemo(() => {
    let paidSum = 0;
    let dueSum = 0;
    for (const item of enriched) {
      if (item.balance.state === 'PAID') paidSum += item.order.price ?? 0;
      else dueSum += item.balance.remainingAmount;
    }
    return { paidSum, dueSum, count: enriched.length };
  }, [enriched]);

  const filtered = useMemo(
    () => (filter === 'semua' ? enriched : enriched.filter((x) => x.balance.state === filter)),
    [enriched, filter],
  );

  const markPaid = async (code: string) => {
    const res = await fetch(`/api/admin/orders/${code}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ paid: true, payment_status: 'approved' }),
    });
    if (res.ok) await load();
    else setError('Gagal mengonfirmasi pembayaran.');
  };

  return (
    <NextAdminShell title="Pembayaran">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pembayaran &amp; Piutang DP</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Pantau pelunasan, sisa tagihan DP, dan konfirmasi pembayaran masuk.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Filter status bayar"
            size="sm"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-40"
          >
            <option value="semua">Semua status</option>
            <option value="UNPAID">UNPAID</option>
            <option value="VERIFYING">VERIFYING</option>
            <option value="DP_PAID">DP_PAID</option>
            <option value="PAID">PAID</option>
          </Select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            Total Lunas
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--success-fg)]">
            {rupiah(totals.paidSum)}
          </p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            Sisa Piutang / DP
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--danger-fg)]">
            {rupiah(totals.dueSum)}
          </p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            Order Bernilai
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{totals.count}</p>
        </div>
      </div>

      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2.5">Kode</th>
              <th className="px-3 py-2.5">Pelanggan</th>
              <th className="px-3 py-2.5">Total</th>
              <th className="px-3 py-2.5">Sisa</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-[var(--text-muted)]">
                  Tidak ada tagihan pada filter ini.
                </td>
              </tr>
            ) : (
              filtered.map(({ order, balance }) => (
                <tr key={order.code}>
                  <td className="px-3 py-2.5 font-mono">
                    <p>{order.code}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {tanggalJam(order.created_at)}
                    </p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{order.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{order.service_label}</p>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{rupiah(order.price ?? 0)}</td>
                  <td className="px-3 py-2.5 tabular-nums text-[var(--danger-fg)]">
                    {balance.remainingAmount > 0 ? rupiah(balance.remainingAmount) : '—'}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono text-[10px]">
                      {balance.state}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {balance.state !== 'PAID' ? (
                      <button
                        type="button"
                        onClick={() => void markPaid(order.code)}
                        className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-[var(--on-accent)]"
                      >
                        <CheckCircle2 className="size-3.5" />
                        Lunas
                      </button>
                    ) : (
                      <span className="font-mono text-[10px] text-[var(--success-fg)]">SELESAI</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </NextAdminShell>
  );
}
