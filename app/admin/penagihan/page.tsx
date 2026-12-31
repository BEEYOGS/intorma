'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CreditCard, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { DatePicker } from '../../../src/components/ui/DatePicker';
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');
  const [selectedOrder, setSelectedOrder] = useState('');
  const [channel, setChannel] = useState<'wa' | 'call' | 'email' | 'visit' | 'internal'>('wa');
  const [outcome, setOutcome] = useState('');
  const [status, setStatus] = useState<CollectionStatus>('promise_to_pay');
  const [promiseDate, setPromiseDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/ops/receivables', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as Partial<ReceivablesResponse> & {
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal memuat piutang (${res.status}).`);
      const items = Array.isArray(json.items) ? json.items : [];
      const totals = json.totals ?? {
        totalOutstanding: 0,
        overdueAmount: 0,
        disputedCount: 0,
        count: items.length,
      };
      setData({
        paymentTermsDays: json.paymentTermsDays ?? 7,
        reminderDaysBeforeDue: json.reminderDaysBeforeDue ?? 2,
        totals,
        items,
      });
      setSelectedOrder((prev) => prev || items[0]?.orderCode || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat piutang.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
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
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mencatat follow-up.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal mencatat follow-up.');
      setNotice(`Aktivitas penagihan ${selectedOrder} tersimpan.`);
      setOutcome('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat follow-up.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <NextAdminShell title="Piutang & Penagihan">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
              <CreditCard className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Piutang &amp; Penagihan (AR)
            </h1>
            <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
              Termin aktif: {data?.paymentTermsDays ?? 7} hari · Reminder H-
              {data?.reminderDaysBeforeDue ?? 2} (diatur dari Owner Control Center).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
          >
            {notice}
          </div>
        )}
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

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Total Piutang
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
              {rupiah(data?.totals.totalOutstanding ?? 0)}
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Overdue
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-danger-fg)]">
              {rupiah(data?.totals.overdueAmount ?? 0)}
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Dispute (Reminder Pause)
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
              {data?.totals.disputedCount ?? 0}
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Invoice Terbuka
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
              {data?.totals.count ?? 0}
            </p>
          </div>
        </div>

        <section className="oc-card space-y-3 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            Catat Follow-Up / Janji Bayar / Dispute
          </h2>
          <form onSubmit={handleLog} className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              required
              value={selectedOrder}
              onChange={(e) => setSelectedOrder(e.target.value)}
              placeholder="Kode order"
              className="oc-input h-10 rounded-[4px] px-3 font-mono text-xs"
            />
            <Select
              aria-label="Kanal"
              value={channel}
              onChange={(e) => setChannel(e.target.value as typeof channel)}
            >
              <option value="wa">WhatsApp</option>
              <option value="call">Telepon</option>
              <option value="email">Email</option>
              <option value="visit">Kunjungan</option>
              <option value="internal">Internal</option>
            </Select>
            <Select
              aria-label="Status penagihan"
              value={status}
              onChange={(e) => setStatus(e.target.value as CollectionStatus)}
            >
              <option value="promise_to_pay">Janji bayar</option>
              <option value="overdue">Overdue</option>
              <option value="disputed">Dispute (Pause reminder)</option>
              <option value="collection_hold">Collection hold</option>
            </Select>
            <DatePicker
              aria-label="Tanggal janji bayar"
              value={promiseDate}
              onChange={setPromiseDate}
            />
            <input
              required
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="Hasil follow-up"
              className="oc-input h-10 rounded-[4px] px-3 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="oc-btn oc-btn-contrast min-h-10 justify-center rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50 sm:col-span-2 lg:col-span-5"
            >
              Simpan Aktivitas
            </button>
          </form>
        </section>

        <section className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              <tr>
                <th className="px-3.5 py-2.5">Order</th>
                <th className="px-3.5 py-2.5">Pelanggan</th>
                <th className="px-3.5 py-2.5">Sisa Tagihan</th>
                <th className="px-3.5 py-2.5">Jatuh Tempo / Aging</th>
                <th className="px-3.5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-muted)]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-3.5 py-6 text-center text-[var(--v2-text-muted)]">
                    Memuat data piutang…
                  </td>
                </tr>
              ) : (data?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3.5 py-6 text-center text-[var(--v2-text-faint)]">
                    Tidak ada piutang terbuka.
                  </td>
                </tr>
              ) : (
                (data?.items ?? []).map((item) => (
                  <tr key={item.orderCode} className="hover:bg-[var(--v2-row-hover)]">
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-[var(--v2-text-base)]">
                      {item.orderCode}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {item.customerName}{' '}
                      <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                        {item.customerWaMasked}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums">
                      {rupiah(item.remainingAmount)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-[var(--v2-text-muted)]">
                      {item.dueDate} (
                      {item.daysOverdue > 0 ? `+${item.daysOverdue} hr` : item.agingBucket})
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">
                      {item.collectionStatus}
                      {item.reminderPaused ? ' [PAUSE]' : ''}
                    </td>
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
