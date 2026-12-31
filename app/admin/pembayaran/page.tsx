'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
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
  const [unauthorized, setUnauthorized] = useState(false);
  const [filter, setFilter] = useState('semua');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders() });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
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
    setError('');
    try {
      const res = await fetch(`/api/admin/orders/${code}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ paid: true, payment_status: 'approved' }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        setError('Sesi admin berakhir. Masuk ulang terlebih dahulu.');
        return;
      }
      if (res.ok) await load();
      else setError(`Gagal mengonfirmasi pembayaran (${res.status}).`);
    } catch {
      setError('Gagal terhubung ke server saat mengonfirmasi pembayaran.');
    }
  };

  return (
    <NextAdminShell title="Pembayaran">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Pembayaran &amp; Piutang DP
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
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
            className="oc-btn oc-btn-neutral min-h-8 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Total Lunas
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
            {rupiah(totals.paidSum)}
          </p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Sisa Piutang / DP
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--v2-danger-fg)]">
            {rupiah(totals.dueSum)}
          </p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Order Bernilai
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
            {totals.count}
          </p>
        </div>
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
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            <tr>
              <th className="px-3.5 py-2.5">Kode</th>
              <th className="px-3.5 py-2.5">Pelanggan</th>
              <th className="px-3.5 py-2.5">Total</th>
              <th className="px-3.5 py-2.5">Sisa</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--v2-border-muted)]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3.5 py-6 text-center text-[var(--v2-text-muted)]">
                  Memuat tagihan…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3.5 py-6 text-center text-[var(--v2-text-faint)]">
                  Tidak ada tagihan pada filter ini.
                </td>
              </tr>
            ) : (
              filtered.map(({ order, balance }) => (
                <tr key={order.code} className="hover:bg-[var(--v2-row-hover)]">
                  <td className="px-3.5 py-2.5 font-mono">
                    <p className="text-[var(--v2-text-base)]">{order.code}</p>
                    <p className="text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                      {tanggalJam(order.created_at)}
                    </p>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <p className="font-medium text-[var(--v2-text-base)]">{order.name}</p>
                    <p className="text-[11px] text-[var(--v2-text-muted)]">{order.service_label}</p>
                  </td>
                  <td className="px-3.5 py-2.5 tabular-nums">{rupiah(order.price ?? 0)}</td>
                  <td className="px-3.5 py-2.5 tabular-nums text-[var(--v2-danger-fg)]">
                    {balance.remainingAmount > 0 ? rupiah(balance.remainingAmount) : '—'}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span
                      className={`inline-flex rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] ${
                        balance.state === 'PAID'
                          ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                          : balance.state === 'UNPAID'
                            ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                            : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                      }`}
                    >
                      {balance.state}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    {balance.state !== 'PAID' ? (
                      <button
                        type="button"
                        onClick={() => void markPaid(order.code)}
                        className="oc-btn oc-btn-primary inline-flex min-h-8 items-center gap-1 rounded-[4px] px-2.5 text-[11px] font-semibold"
                      >
                        <CheckCircle2 className="size-3.5" />
                        Lunas
                      </button>
                    ) : (
                      <span className="font-mono text-[10px] text-[var(--v2-success-fg)]">SELESAI</span>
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
