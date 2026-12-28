import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Wallet } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { getAdminToken } from '../../lib/api';
import { rupiah } from '../../lib/format';

interface ReceivablesData {
  paymentTermsDays: number;
  reminderDaysBeforeDue: number;
  totals: { totalOutstanding: number; overdueAmount: number; disputedCount: number; count: number };
  items: Array<{
    orderCode: string;
    customerName: string;
    customerWaMasked: string;
    remainingAmount: number;
    dueDate: string;
    daysOverdue: number;
    collectionStatus: string;
    reminderPaused: boolean;
  }>;
}

export function AdminReceivablesPage() {
  const [data, setData] = useState<ReceivablesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops/receivables', { headers: { authorization: `Bearer ${getAdminToken()}` } });
      const json = (await res.json().catch(() => ({}))) as ReceivablesData & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat piutang (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat piutang.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AdminShell active="receivables" title="Piutang & Penagihan">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Wallet className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Piutang &amp; Penagihan (AR)
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Termin {data?.paymentTermsDays ?? 7} hari · Reminder H-{data?.reminderDaysBeforeDue ?? 2}.
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total Piutang</p>
            <p className="mt-1 font-mono text-lg font-semibold">{rupiah(data?.totals.totalOutstanding ?? 0)}</p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Overdue</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[var(--danger-fg)]">{rupiah(data?.totals.overdueAmount ?? 0)}</p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Dispute</p>
            <p className="mt-1 font-mono text-lg font-semibold">{data?.totals.disputedCount ?? 0}</p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Invoice Terbuka</p>
            <p className="mt-1 font-mono text-lg font-semibold">{data?.totals.count ?? 0}</p>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2.5">Order</th>
                <th className="px-3 py-2.5">Pelanggan</th>
                <th className="px-3 py-2.5">Sisa Tagihan</th>
                <th className="px-3 py-2.5">Jatuh Tempo</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(data?.items ?? []).length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-[var(--text-muted)]">Tidak ada piutang terbuka.</td></tr>
              ) : (data?.items ?? []).map((item) => (
                <tr key={item.orderCode}>
                  <td className="px-3 py-2 font-mono">{item.orderCode}</td>
                  <td className="px-3 py-2">{item.customerName} <span className="font-mono text-[10px] text-[var(--text-muted)]">{item.customerWaMasked}</span></td>
                  <td className="px-3 py-2 font-mono">{rupiah(item.remainingAmount)}</td>
                  <td className="px-3 py-2 font-mono">{item.dueDate} ({item.daysOverdue > 0 ? `+${item.daysOverdue} hr` : 'aman'})</td>
                  <td className="px-3 py-2 font-mono">{item.collectionStatus}{item.reminderPaused ? ' [PAUSE]' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
