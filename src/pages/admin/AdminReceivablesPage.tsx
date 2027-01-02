import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Wallet } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Select } from '../../components/ui/Input';
import { DatePicker } from '../../components/ui/DatePicker';
import { adminFetch } from '../../lib/api';
import { useApp } from '../../lib/router';
import { rupiah, tanggal } from '../../lib/format';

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

const AR_STATUS_LABEL: Record<string, string> = {
  not_due: 'Belum jatuh tempo',
  due_soon: 'Segera jatuh tempo',
  overdue: 'Lewat tempo',
  promise_to_pay: 'Janji bayar',
  disputed: 'Sengketa (jeda pengingat)',
  collection_hold: 'Ditahan sementara',
  settled: 'Lunas',
  written_off: 'Hapus buku',
};

export function AdminReceivablesPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<ReceivablesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [channel, setChannel] = useState<'wa' | 'call' | 'email' | 'visit' | 'internal'>('wa');
  const [outcome, setOutcome] = useState('');
  const [status, setStatus] = useState<'overdue' | 'promise_to_pay' | 'disputed' | 'collection_hold' | 'settled'>('promise_to_pay');
  const [promiseDate, setPromiseDate] = useState('');
  const [disputeReason, setDisputeReason] = useState('');

  const logActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await adminFetch('/api/admin/ops/receivables/activity', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orderCode,
        channel,
        outcome,
        status,
        promiseDate: status === 'promise_to_pay' && promiseDate ? promiseDate : null,
        disputeReason: status === 'disputed' ? disputeReason : undefined,
      }),
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || `Gagal menyimpan aktivitas (${res.status}).`);
      return;
    }
    setNotice(`Aktivitas penagihan untuk ${orderCode} tersimpan.`);
    setOutcome('');
    setDisputeReason('');
    await load();
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/ops/receivables', undefined, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as ReceivablesData & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat piutang (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat piutang.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AdminShell active="receivables" title="Piutang & Penagihan">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Wallet className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Piutang &amp; Penagihan (AR)
            </h2>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Termin {data?.paymentTermsDays ?? 7} hari · Reminder H-{data?.reminderDaysBeforeDue ?? 2}.
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>
        {notice && <p role="status" className="rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] p-3 text-xs text-[var(--v2-success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3 text-xs text-[var(--v2-danger-fg)]">{error}</p>}
        <form onSubmit={logActivity} className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2 lg:grid-cols-5">
          <input required value={orderCode} onChange={(e) => setOrderCode(e.target.value)} placeholder="Kode order (INT-...)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs text-[var(--v2-text-base)]" />
          <Select aria-label="Kanal" value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
            <option value="wa">WhatsApp</option>
            <option value="call">Telepon</option>
            <option value="email">Email</option>
            <option value="visit">Kunjungan</option>
            <option value="internal">Catatan internal</option>
          </Select>
          <Select aria-label="Status tagihan" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="promise_to_pay">Janji bayar</option>
            <option value="disputed">Sengketa (jeda pengingat)</option>
            <option value="collection_hold">Ditahan sementara</option>
            <option value="overdue">Lewat tempo</option>
            <option value="settled">Lunas</option>
          </Select>
          <input required value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="Hasil komunikasi" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)]" />
          <button type="submit" className="oc-btn-contrast min-h-11 cursor-pointer rounded-[4px] px-4 text-xs font-semibold">Catat Aktivitas</button>
          {status === 'promise_to_pay' && (
            <DatePicker value={promiseDate} onChange={setPromiseDate} aria-label="Tanggal janji bayar" className="sm:col-span-2 lg:col-span-5" />
          )}
          {status === 'disputed' && (
            <input required value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Alasan sengketa / pause reminder otomatis" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)] sm:col-span-2 lg:col-span-5" />
          )}
        </form>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Total Piutang</p>
            <p className="mt-1 font-mono text-lg font-semibold">{rupiah(data?.totals?.totalOutstanding ?? 0)}</p>
          </div>
          <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Overdue</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[var(--v2-danger-fg)]">{rupiah(data?.totals?.overdueAmount ?? 0)}</p>
          </div>
          <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Dispute</p>
            <p className="mt-1 font-mono text-lg font-semibold">{data?.totals?.disputedCount ?? 0}</p>
          </div>
          <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Invoice Terbuka</p>
            <p className="mt-1 font-mono text-lg font-semibold">{data?.totals?.count ?? 0}</p>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-[var(--v2-border-base)] font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">
              <tr>
                <th className="px-3 py-2.5">Order</th>
                <th className="px-3 py-2.5">Pelanggan</th>
                <th className="px-3 py-2.5">Sisa Tagihan</th>
                <th className="px-3 py-2.5">Jatuh Tempo</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-base)]">
              {(data?.items ?? []).length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-[var(--v2-text-muted)]">Tidak ada piutang terbuka.</td></tr>
              ) : (data?.items ?? []).map((item) => (
                <tr key={item.orderCode}>
                  <td className="px-3 py-2 font-mono">{item.orderCode}</td>
                  <td className="px-3 py-2">{item.customerName} <span className="font-mono text-[10px] text-[var(--v2-text-muted)]">{item.customerWaMasked}</span></td>
                  <td className="px-3 py-2 font-mono">{rupiah(item.remainingAmount)}</td>
                  <td className="px-3 py-2 font-mono">{tanggal(item.dueDate)} ({item.daysOverdue > 0 ? `+${item.daysOverdue} hr` : 'aman'})</td>
                  <td className="px-3 py-2">{AR_STATUS_LABEL[item.collectionStatus] ?? item.collectionStatus}{item.reminderPaused ? ' · Pengingat dijeda' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
