import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { AppLink } from '../../lib/router';
import { Select } from '../../components/ui/Input';
import { getAdminToken } from '../../lib/api';
import { buildSlaRadar, type SlaBucket } from '../../lib/sla-radar';
import { tanggalJam } from '../../lib/format';
import type { Order } from '../../lib/types';

const BUCKET_LABEL: Record<SlaBucket, string> = {
  OVERDUE: 'Terlambat',
  DUE_SOON: '≤ 24 Jam',
  ON_TRACK: 'Aman',
  NO_DEADLINE: 'Tanpa Deadline',
};

function bucketBadgeClass(bucket: SlaBucket): string {
  if (bucket === 'OVERDUE') {
    return 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]';
  }
  if (bucket === 'DUE_SOON') {
    return 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]';
  }
  if (bucket === 'ON_TRACK') {
    return 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]';
  }
  return 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]';
}

export function AdminDeadlinePage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [filter, setFilter] = useState('semua');

  const load = useCallback(async () => {
    const token = getAdminToken();
    if (!token) {
      setUnauthorized(true);
      setError('Sesi admin belum aktif. Masuk terlebih dahulu.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk melihat radar deadline.');
      }
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat radar deadline (HTTP ${res.status}).`);
      if (!Array.isArray(json.orders)) {
        throw new Error('Respons radar deadline tidak valid.');
      }
      setOrders(json.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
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
    <AdminShell active="deadline" title="Radar Deadline">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
              Radar Deadline &amp; SLA Produksi
            </h1>
            <p className="text-xs text-[var(--v2-text-muted)]">
              Prioritas otomatis pesanan aktif berdasarkan sisa waktu menuju deadline.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter SLA"
              size="sm"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-44"
            >
              <option value="semua">Semua aktif</option>
              <option value="OVERDUE">Terlambat</option>
              <option value="DUE_SOON">≤ 24 Jam</option>
              <option value="ON_TRACK">Aman</option>
              <option value="NO_DEADLINE">Tanpa Deadline</option>
            </Select>
            <button
              type="button"
              onClick={() => void load()}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat ulang
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
          >
            <span>{error}</span>
            {unauthorized && (
              <AppLink
                href="/admin/login"
                className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
              >
                Masuk Admin
              </AppLink>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Terlambat
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-danger-fg)]">
              {radar.counts.OVERDUE}
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              ≤ 24 Jam
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-warning-fg)]">
              {radar.counts.DUE_SOON}
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Aman
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
              {radar.counts.ON_TRACK}
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Tanpa Deadline
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {radar.counts.NO_DEADLINE}
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {loading ? (
            <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-sm text-[var(--v2-text-muted)]">
              Memuat radar deadline…
            </p>
          ) : visible.length === 0 ? (
            <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-sm text-[var(--v2-text-faint)]">
              Tidak ada pesanan pada kategori SLA ini.
            </p>
          ) : (
            visible.map(({ order, bucket, hoursRemaining }) => (
              <article
                key={order.code}
                className="oc-card flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AppLink
                      href="/admin/pesanan"
                      className="font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-accent)] hover:underline"
                    >
                      {order.code}
                    </AppLink>
                    <span
                      className={`inline-flex rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] ${bucketBadgeClass(bucket)}`}
                    >
                      {BUCKET_LABEL[bucket]}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[var(--v2-text-base)]">
                    {order.name} — {order.service_label}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                    {order.deadline_at
                      ? `Deadline: ${tanggalJam(order.deadline_at)}`
                      : 'Deadline belum diatur'}
                    {hoursRemaining !== null
                      ? ` · ${hoursRemaining < 0 ? `lewat ${Math.abs(hoursRemaining)} jam` : `sisa ${hoursRemaining} jam`}`
                      : ''}
                  </p>
                </div>
                <AppLink
                  href="/admin/pesanan"
                  className="oc-btn oc-btn-neutral inline-flex min-h-9 items-center rounded-[4px] px-3 text-xs font-medium"
                >
                  Lihat di Pesanan
                </AppLink>
              </article>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
}
