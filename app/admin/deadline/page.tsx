'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { buildSlaRadar, type SlaBucket } from '../../../src/lib/sla-radar';
import { tanggalJam } from '../../../src/lib/format';
import type { Order } from '../../../src/lib/types';

const BUCKET_LABEL: Record<SlaBucket, string> = {
  OVERDUE: 'Terlambat',
  DUE_SOON: '≤ 24 Jam',
  ON_TRACK: 'Aman',
  NO_DEADLINE: 'Tanpa Deadline',
};

export default function AdminDeadlinePage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('semua');

  const load = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setError('Sesi admin belum aktif.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) {
        setError(json.error || `Gagal memuat radar deadline (HTTP ${res.status}).`);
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

  const radar = useMemo(() => buildSlaRadar(orders), [orders]);
  const visible = useMemo(
    () => (filter === 'semua' ? radar.items : radar.items.filter((i) => i.bucket === filter)),
    [radar, filter],
  );

  return (
    <NextAdminShell title="Radar Deadline">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Radar Deadline &amp; SLA Produksi</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Prioritas otomatis pesanan aktif berdasarkan sisa waktu menuju deadline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select aria-label="Filter SLA" size="sm" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-44">
            <option value="semua">Semua aktif</option>
            <option value="OVERDUE">Terlambat</option>
            <option value="DUE_SOON">≤ 24 Jam</option>
            <option value="ON_TRACK">Aman</option>
            <option value="NO_DEADLINE">Tanpa Deadline</option>
          </Select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} /> Muat ulang
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60 p-3.5 text-xs"
        >
          <span className="text-[var(--v2-danger-fg)]">{error}</span>
          <Link href="/admin/login" className="oc-btn oc-btn-primary min-h-9">
            Masuk Admin
          </Link>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Terlambat</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-danger-fg)]">{radar.counts.OVERDUE}</p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">≤ 24 Jam</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-warning-fg)]">{radar.counts.DUE_SOON}</p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Aman</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">{radar.counts.ON_TRACK}</p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Tanpa Deadline</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">{radar.counts.NO_DEADLINE}</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {visible.length === 0 ? (
          <p className="card p-6 text-center text-sm text-[var(--text-muted)]">
            Tidak ada pesanan pada kategori SLA ini.
          </p>
        ) : (
          visible.map(({ order, bucket, hoursRemaining }) => (
            <article key={order.code} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/pesanan/${order.code}`} className="font-mono text-xs font-semibold text-[var(--accent)] hover:underline">
                    {order.code}
                  </Link>
                  <span className="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono text-[10px]">
                    {BUCKET_LABEL[bucket]}
                  </span>
                </div>
                <p className="text-sm font-medium">{order.name} — {order.service_label}</p>
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  {order.deadline_at ? `Deadline: ${tanggalJam(order.deadline_at)}` : 'Deadline belum diatur'}
                  {hoursRemaining !== null ? ` · ${hoursRemaining < 0 ? `lewat ${Math.abs(hoursRemaining)} jam` : `sisa ${hoursRemaining} jam`}` : ''}
                </p>
              </div>
              <Link
                href={`/admin/pesanan/${order.code}`}
                className="inline-flex min-h-9 items-center rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
              >
                Buka Detail
              </Link>
            </article>
          ))
        )}
      </div>
    </NextAdminShell>
  );
}
