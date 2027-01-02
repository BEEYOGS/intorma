import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  Signature,
  Truck,
  UserRound,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import { adminFetch, api } from '../../lib/api';
import { AppLink } from '../../lib/router';
import { tanggal, tanggalJam, waHref } from '../../lib/format';
import { fieldStatusLabel } from '../../lib/workflow';
import type { FieldStatus, Order } from '../../lib/types';
import { useAdminData } from './useAdminData';

type RangeFilter = 'semua' | 'hari-ini' | 'minggu-ini' | 'lewat';

const STATUS_TONE: Record<FieldStatus, string> = {
  belum: 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]',
  dijadwalkan: 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ',
  berangkat: 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ',
  dikerjakan: 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]',
  selesai: 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]',
  batal: 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]',
};

const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function dateKey(iso: string | null): string {
  if (!iso) return 'tanpa-jadwal';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'tanpa-jadwal';
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function groupLabel(key: string): string {
  if (key === 'tanpa-jadwal') return 'Belum dijadwalkan';
  const date = new Date(key + 'T00:00:00');
  const today = startOfDay(new Date());
  const diff = Math.round((startOfDay(date) - today) / 86_400_000);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Besok';
  if (diff === -1) return 'Kemarin';
  return tanggal(date.toISOString());
}

function fieldOrders(orders: Order[]): Order[] {
  return orders.filter(
    (order) =>
      order.workflow.field.enabled &&
      order.status !== 'batal' &&
      order.workflow.field.status !== 'batal',
  );
}

export function AdminFieldPage() {
  const { data, loading, error, reload } = useAdminData();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'aktif' | FieldStatus | 'semua'>('aktif');
  const [range, setRange] = useState<RangeFilter>('semua');
  const [busy, setBusy] = useState<string | null>(null);
  const [routeOpen, setRouteOpen] = useState(false);
  const [originLat, setOriginLat] = useState('');
  const [originLng, setOriginLng] = useState('');
  const [destLat, setDestLat] = useState('');
  const [destLng, setDestLng] = useState('');
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeOut, setRouteOut] = useState<{
    ok: boolean;
    unconfigured?: boolean;
    estimateOnly: boolean;
    distanceKm: number;
    durationMinutes: number | null;
    straightLineKm: number;
    provider: string;
    note: string;
    error?: string;
  } | null>(null);

  const calcRoute = async () => {
    setRouteBusy(true);
    setRouteOut(null);
    try {
      const res = await adminFetch('/api/integrations/maps/route', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: Number(originLat), lng: Number(originLng) },
          destination: { lat: Number(destLat), lng: Number(destLng) },
        }),
      });
      const json = (await res.json()) as NonNullable<typeof routeOut>;
      setRouteOut(json);
    } catch (err) {
      setRouteOut({
        ok: false,
        estimateOnly: true,
        distanceKm: 0,
        durationMinutes: null,
        straightLineKm: 0,
        provider: 'error',
        note: err instanceof Error ? err.message : 'Gagal menghitung rute.',
        error: err instanceof Error ? err.message : 'Gagal menghitung rute.',
      });
    } finally {
      setRouteBusy(false);
    }
  };

  const orders = data?.orders ?? [];
  const tasks = useMemo(() => fieldOrders(orders), [orders]);

  const metrics = useMemo(() => {
    const result = { total: tasks.length, dijadwalkan: 0, berangkat: 0, dikerjakan: 0, selesai: 0, overdue: 0 };
    const now = Date.now();
    for (const order of tasks) {
      const field = order.workflow.field;
      if (field.status === 'dijadwalkan') result.dijadwalkan += 1;
      if (field.status === 'berangkat') result.berangkat += 1;
      if (field.status === 'dikerjakan') result.dikerjakan += 1;
      if (field.status === 'selesai') result.selesai += 1;
      if (
        field.scheduled_at &&
        field.status !== 'selesai' &&
        new Date(field.scheduled_at).getTime() < now
      ) {
        result.overdue += 1;
      }
    }
    return result;
  }, [tasks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const today = startOfDay(now);
    const weekEnd = today + 7 * 86_400_000;
    return tasks
      .filter((order) => {
        const field = order.workflow.field;
        if (statusFilter === 'aktif') {
          if (field.status === 'selesai' || field.status === 'belum') return false;
        } else if (statusFilter !== 'semua' && field.status !== statusFilter) {
          return false;
        }
        if (range !== 'semua') {
          if (!field.scheduled_at) return range === 'lewat';
          const time = new Date(field.scheduled_at).getTime();
          if (range === 'hari-ini' && (time < today || time >= today + 86_400_000)) return false;
          if (range === 'minggu-ini' && (time < today || time >= weekEnd)) return false;
          if (range === 'lewat' && time >= today) return false;
        }
        if (q) {
          const hay = [order.code, order.name, field.crew, field.address, field.contact_name].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const at = a.workflow.field.scheduled_at;
        const bt = b.workflow.field.scheduled_at;
        if (!at && !bt) return a.code.localeCompare(b.code);
        if (!at) return 1;
        if (!bt) return -1;
        return new Date(at).getTime() - new Date(bt).getTime();
      });
  }, [tasks, statusFilter, range, query]);

  const groups = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const order of filtered) {
      const key = dateKey(order.workflow.field.scheduled_at);
      const list = map.get(key) ?? [];
      list.push(order);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const updateStatus = async (order: Order, status: FieldStatus) => {
    if (busy) return;
    setBusy(order.code);
    try {
      await api.adminUpdateOrderField(order.code, { field: { ...order.workflow.field, status } });
      showToast(order.code + ': ' + fieldStatusLabel(status) + '.', 'success');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status lapangan.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const nextAction = (status: FieldStatus): { to: FieldStatus; label: string } | null => {
    if (status === 'dijadwalkan') return { to: 'berangkat', label: 'Berangkat' };
    if (status === 'berangkat') return { to: 'dikerjakan', label: 'Mulai kerja' };
    if (status === 'dikerjakan') return { to: 'selesai', label: 'Selesai' };
    return null;
  };

  return (
    <AdminShell
      active="field"
      title="Tim Lapangan"
      actions={
        <Button variant="secondary" size="sm" onClick={() => void reload()} loading={loading}>
          <RefreshCw aria-hidden="true" className="size-3.5" />
          Muat ulang
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { label: 'Dijadwalkan', value: metrics.dijadwalkan, hint: 'Siap berangkat' },
            { label: 'Di jalan', value: metrics.berangkat, hint: 'Menuju lokasi' },
            { label: 'Dikerjakan', value: metrics.dikerjakan, hint: 'Sedang instalasi' },
            { label: 'Selesai', value: metrics.selesai, hint: 'Sudah serah terima' },
            { label: 'Lewat jadwal', value: metrics.overdue, hint: 'Perlu reschedule' },
          ].map((item) => (
            <div key={item.label} className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">{item.label}</p>
              <p className={cx('mt-1 font-mono text-2xl font-semibold tabular-nums', item.label === 'Lewat jadwal' && item.value > 0 && 'text-[var(--v2-danger-fg)]')}>{item.value}</p>
              <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">{item.hint}</p>
            </div>
          ))}
        </div>

        <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)]">
          <button
            type="button"
            aria-expanded={routeOpen}
            onClick={() => setRouteOpen((v) => !v)}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-medium text-[var(--v2-text-base)] cursor-pointer hover:bg-[var(--v2-row-hover)]"
          >
            <span className="flex items-center gap-2">
              <Navigation aria-hidden="true" className="size-3.5 text-[var(--v2-text-accent)]" />
              <span>Estimasi Jarak &amp; Rute Lapangan</span>
              <span className="oc-tag">Maps Routes / Haversine</span>
            </span>
            <span className="font-mono text-[11px] text-[var(--v2-text-faint)]">
              {routeOpen ? 'Tutup' : 'Buka'}
            </span>
          </button>
          {routeOpen && (
            <div className="space-y-3 border-t-[0.5px] border-[var(--v2-border-muted)] p-4">
              <p className="text-[11.5px] text-[var(--v2-text-muted)]">
                Hitung jarak kru dari titik studio ke lokasi instalasi. Saat <span className="font-mono">GOOGLE_MAPS_API_KEY</span> belum diisi, server mengembalikan jarak garis lurus (Haversine) bertanda estimasi.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-[10.5px] text-[var(--v2-text-faint)]">
                  Asal Lat
                  <input
                    inputMode="decimal"
                    value={originLat}
                    onChange={(e) => setOriginLat(e.target.value)}
                    placeholder="0.9061"
                    className="oc-input mt-1 font-mono"
                  />
                </label>
                <label className="text-[10.5px] text-[var(--v2-text-faint)]">
                  Asal Lng
                  <input
                    inputMode="decimal"
                    value={originLng}
                    onChange={(e) => setOriginLng(e.target.value)}
                    placeholder="108.9869"
                    className="oc-input mt-1 font-mono"
                  />
                </label>
                <label className="text-[10.5px] text-[var(--v2-text-faint)]">
                  Tujuan Lat
                  <input
                    inputMode="decimal"
                    value={destLat}
                    onChange={(e) => setDestLat(e.target.value)}
                    placeholder="0.9182"
                    className="oc-input mt-1 font-mono"
                  />
                </label>
                <label className="text-[10.5px] text-[var(--v2-text-faint)]">
                  Tujuan Lng
                  <input
                    inputMode="decimal"
                    value={destLng}
                    onChange={(e) => setDestLng(e.target.value)}
                    placeholder="108.9950"
                    className="oc-input mt-1 font-mono"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={routeBusy}
                  disabled={!originLat.trim() || !originLng.trim() || !destLat.trim() || !destLng.trim()}
                  onClick={() => void calcRoute()}
                >
                  <MapPin aria-hidden="true" className="size-3.5" />
                  Hitung jarak
                </Button>
                <span className="text-[11px] text-[var(--v2-text-faint)]">
                  Estimasi saja — bukan jaminan waktu tiba.
                </span>
              </div>
              {routeOut && (
                <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 font-mono text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular-nums text-[var(--v2-text-base)]">
                      {routeOut.distanceKm > 0 ? `${routeOut.distanceKm.toLocaleString('id-ID')} km` : '—'}
                      {routeOut.durationMinutes != null ? ` · ± ${routeOut.durationMinutes} mnt` : ''}
                    </span>
                    <span className="oc-tag">{routeOut.provider}</span>
                  </div>
                  <p className="mt-1 font-sans text-[11.5px] text-[var(--v2-text-muted)]">
                    {routeOut.note || routeOut.error}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--v2-border-base)] p-3">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari kode, kru, alamat…" className="pl-8" aria-label="Cari tugas lapangan" />
            </div>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter status lapangan">
              {([
                ['aktif', 'Aktif'],
                ['dijadwalkan', 'Jadwal'],
                ['berangkat', 'Jalan'],
                ['dikerjakan', 'Kerja'],
                ['selesai', 'Selesai'],
                ['semua', 'Semua'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={cx(
                    'rounded-[4px] border-[0.5px] px-2.5 py-1.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer',
                    statusFilter === value
                      ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-faint)] hover:text-[var(--v2-text-base)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="ml-auto flex gap-1" role="group" aria-label="Rentang jadwal">
              {([
                ['semua', 'Semua'],
                ['hari-ini', 'Hari ini'],
                ['minggu-ini', '7 hari'],
                ['lewat', 'Lewat'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRange(value)}
                  className={cx(
                    'rounded-md px-2 py-1.5 text-[10px] font-medium',
                    range === value
                      ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                      : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-[var(--v2-text-muted)]">{filtered.length} tugas</span>
          </div>

          {loading && !data ? (
            <LoadingSkeleton rows={4} />
          ) : error ? (
            <ErrorState title="Gagal memuat tugas lapangan" description={error} onRetry={() => void reload()} />
          ) : groups.length === 0 ? (
            <EmptyState
              title="Belum ada tugas lapangan"
              description="Aktifkan 'Butuh tim lapangan' di panel SPK pesanan untuk membuat jadwal instalasi."
            />
          ) : (
            <div className="divide-y divide-[var(--v2-border-base)]">
              {groups.map(([key, list]) => (
                <section key={key} className="p-3">
                  <h2 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--v2-text-muted)]">
                    <CalendarDays aria-hidden="true" className="size-3.5" />
                    {groupLabel(key)}
                    <span className="font-normal text-[var(--v2-text-muted)]">· {list.length}</span>
                  </h2>
                  <div className="mt-2.5 grid gap-2.5 lg:grid-cols-2">
                    {list.map((order) => {
                      const field = order.workflow.field;
                      const next = nextAction(field.status);
                      const overdue =
                        field.scheduled_at &&
                        field.status !== 'selesai' &&
                        new Date(field.scheduled_at).getTime() < Date.now();
                      return (
                        <article key={order.code} className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className={cx('inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold', STATUS_TONE[field.status])}>
                                <Truck aria-hidden="true" className="size-3" />
                                {fieldStatusLabel(field.status)}
                              </span>
                              <h3 className="mt-1.5 truncate text-sm font-semibold">{order.name}</h3>
                              <p className="truncate font-mono text-[10px] text-[var(--v2-text-muted)]">{order.code} · {order.service_label}</p>
                            </div>
                            <p className="shrink-0 font-mono text-[10px] text-[var(--v2-text-muted)]">
                              {field.scheduled_at ? tanggalJam(field.scheduled_at) : 'Tanpa jadwal'}
                            </p>
                          </div>

                          <div className="mt-2.5 space-y-1 text-[11px]">
                            <p className="flex items-start gap-1.5 text-[var(--v2-text-muted)]">
                              <MapPin aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-[var(--v2-text-muted)]" />
                              <span className="line-clamp-2">{field.address || 'Alamat belum diisi'}</span>
                            </p>
                            <p className="flex items-center gap-1.5 text-[var(--v2-text-muted)]">
                              <UserRound aria-hidden="true" className="size-3 shrink-0" />
                              {field.crew || 'Kru belum ditentukan'}
                            </p>
                            {field.contact_name && (
                              <p className="flex items-center gap-1.5 text-[var(--v2-text-muted)]">
                                <Phone aria-hidden="true" className="size-3 shrink-0" />
                                {field.contact_name}
                              </p>
                            )}
                          </div>

                          {overdue && (
                            <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-[var(--v2-danger-bg)] px-2 py-1 text-[10px] font-medium text-[var(--v2-danger-fg)]">
                              <AlertTriangle aria-hidden="true" className="size-3" />
                              Sudah lewat jadwal
                            </p>
                          )}
                          {field.status === 'selesai' && (
                            <p className="mt-2 inline-flex items-center gap-1 text-[10px] text-[var(--v2-success-fg)]">
                              <CheckCircle2 aria-hidden="true" className="size-3" />
                              Diterima {field.signature || '-'} · {field.completed_at ? tanggalJam(field.completed_at) : '-'}
                            </p>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--v2-border-base)] pt-2.5">
                            {next && (
                              <Button size="sm" loading={busy === order.code} disabled={busy !== null} onClick={() => void updateStatus(order, next.to)}>
                                {next.to === 'berangkat' ? <Navigation aria-hidden="true" className="size-3.5" /> : next.to === 'selesai' ? <Signature aria-hidden="true" className="size-3.5" /> : <Clock3 aria-hidden="true" className="size-3.5" />}
                                {next.label}
                              </Button>
                            )}
                            {field.contact_name && (
                              <a href={waHref(order.wa, 'Halo ' + order.name + ', tim ' + (field.crew || 'instalasi') + ' menuju lokasi.')} target="_blank" rel="noreferrer" className="rounded-md px-2 py-1.5 text-[11px] font-medium text-[var(--v2-text-accent)] hover:bg-[var(--v2-bg-layer-02)]">
                                Chat klien
                              </a>
                            )}
                            {field.before_url && <a href={field.before_url} target="_blank" rel="noreferrer" className="rounded-md px-2 py-1.5 text-[11px] font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]">Foto awal</a>}
                            {field.after_url && <a href={field.after_url} target="_blank" rel="noreferrer" className="rounded-md px-2 py-1.5 text-[11px] font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]">Foto akhir</a>}
                            <AppLink href="/admin" className="ml-auto text-[11px] font-medium text-[var(--v2-text-accent)] hover:underline">Pesanan</AppLink>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
