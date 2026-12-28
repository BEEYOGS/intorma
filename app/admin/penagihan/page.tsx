'use client';

import { useCallback, useEffect, useState } from 'react';
import { CreditCard, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { rupiah } from '../../../src/lib/format';
import type { CollectionStatus, ReceivableItemView } from '../../../server/lib/ops-store';

interface ReceivablesResponse {
  paymentTermsDays: number;
  reminderDaysBeforeDue: number;
  totals: { totalOutstanding: number; overdueAmount: number; disputedCount: number; count: number };
  items: ReceivableItemView[];
}

export default function AdminPenagihanPage() {
  const [data, setData] = useState<ReceivablesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedOrder, setSelectedOrder] = useState('');
  const [channel, setChannel] = useState<'wa' | 'call' | 'email' | 'visit' | 'internal'>('wa');
  const [outcome, setOutcome] = useState('');
  const [status, setStatus] = useState<CollectionStatus>('promise_to_pay');
  const [promiseDate, setPromiseDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops/receivables', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as ReceivablesResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat piutang (${res.status}).`);
      setData(json);
      if (!selectedOrder && json.items[0]) setSelectedOrder(json.items[0].orderCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat piutang.');
    } finally {
      setLoading(false);
    }
  }, [selectedOrder]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await fetch('/api/admin/ops/receivables', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${getNextAdminToken()}`,
      },
      body: JSON.stringify({
        orderCode: selectedOrder,
        channel,
        outcome,
        status,
        promiseDate: promiseDate || null,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal mencatat follow-up.');
      return;
    }
    setNotice(`Aktivitas penagihan ${selectedOrder} tersimpan.`);
    setOutcome('');
    await load();
  };

  return (
    <NextAdminShell title="Piutang & Penagihan">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <CreditCard className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Piutang &amp; Penagihan (AR)
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Termin aktif: {data?.paymentTermsDays ?? 7} hari · Reminder H-{data?.reminderDaysBeforeDue ?? 2} (diatur dari Owner Control Center).
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 text-xs font-medium">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="card p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total Piutang</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{rupiah(data?.totals.totalOutstanding ?? 0)}</p>
          </div>
          <div className="card p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Overdue</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--danger-fg)]">{rupiah(data?.totals.overdueAmount ?? 0)}</p>
          </div>
          <div className="card p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Dispute (Reminder Pause)</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{data?.totals.disputedCount ?? 0}</p>
          </div>
          <div className="card p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Invoice Terbuka</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{data?.totals.count ?? 0}</p>
          </div>
        </div>

        <section className="card space-y-3 p-5">
          <h2 className="text-base font-semibold">Catat Follow-Up / Janji Bayar / Dispute</h2>
          <form onSubmit={handleLog} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <input required value={selectedOrder} onChange={(e) => setSelectedOrder(e.target.value)} placeholder="Kode order" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-mono" />
            <Select aria-label="Kanal" value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
              <option value="wa">WhatsApp</option>
              <option value="call">Telepon</option>
              <option value="email">Email</option>
              <option value="visit">Kunjungan</option>
              <option value="internal">Internal</option>
            </Select>
            <Select aria-label="Status penagihan" value={status} onChange={(e) => setStatus(e.target.value as CollectionStatus)}>
              <option value="promise_to_pay">Janji bayar</option>
              <option value="overdue">Overdue</option>
              <option value="disputed">Dispute (Pause reminder)</option>
              <option value="collection_hold">Collection hold</option>
            </Select>
            <input type="date" aria-label="Tanggal janji bayar" value={promiseDate} onChange={(e) => setPromiseDate(e.target.value)} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <input required value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="Hasil follow-up" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] sm:col-span-2 lg:col-span-5">
              Simpan Aktivitas
            </button>
          </form>
        </section>

        <section className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2.5">Order</th>
                <th className="px-3 py-2.5">Pelanggan</th>
                <th className="px-3 py-2.5">Sisa Tagihan</th>
                <th className="px-3 py-2.5">Jatuh Tempo / Aging</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(data?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[var(--text-muted)]">Tidak ada piutang terbuka.</td>
                </tr>
              ) : (
                (data?.items ?? []).map((item) => (
                  <tr key={item.orderCode}>
                    <td className="px-3 py-2 font-mono">{item.orderCode}</td>
                    <td className="px-3 py-2">{item.customerName} <span className="font-mono text-[10px] text-[var(--text-muted)]">{item.customerWaMasked}</span></td>
                    <td className="px-3 py-2 font-mono tabular-nums">{rupiah(item.remainingAmount)}</td>
                    <td className="px-3 py-2 font-mono">{item.dueDate} ({item.daysOverdue > 0 ? `+${item.daysOverdue} hr` : item.agingBucket})</td>
                    <td className="px-3 py-2 font-mono">{item.collectionStatus}{item.reminderPaused ? ' [PAUSE]' : ''}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </div>
    </NextAdminShell>
  );
}
