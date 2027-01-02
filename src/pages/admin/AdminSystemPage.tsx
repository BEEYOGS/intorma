import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  Trash2,
  Wifi,
} from '../../components/ui/d2-icons';
import buildInfo from 'virtual:build-info';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { AppLink } from '../../lib/router';
import { useToast } from '../../components/ui/Toast';
import { api, type HealthResponse } from '../../lib/api';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import type { StudioCapacity } from '../../lib/capacity';

const dateTime = (iso: string | null | undefined): string => {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

const duration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '-';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours} jam ${minutes} menit`;
  return `${minutes} menit`;
};

function StatusDot({ ok }: { ok: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-1.5 rounded-full ${ok ? 'bg-[var(--v2-success-fg)]' : 'bg-[var(--v2-warning-fg)]'}`}
    />
  );
}

function Gateway({ label, ok, detail }: { label: string; ok: boolean; detail?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--v2-border-base)] px-2.5 py-2">
      <span className="flex items-center gap-1.5 text-xs text-[var(--v2-text-muted)]">
        <StatusDot ok={ok} />
        {label}
      </span>
      <span className="text-[11px] text-[var(--v2-text-muted)]">{detail ?? (ok ? 'aktif' : 'nonaktif')}</span>
    </div>
  );
}

function Metric({
  label,
  value,
  danger,
  tone,
}: {
  label: string;
  value: string;
  danger?: boolean;
  tone?: 'ok' | 'warn' | 'danger';
}) {
  const color =
    tone === 'danger' || danger
      ? 'text-[var(--v2-danger-fg)]'
      : tone === 'warn'
        ? 'text-[var(--v2-warning-fg)]'
        : tone === 'ok'
          ? 'text-[var(--v2-success-fg)]'
          : 'text-[var(--v2-text-base)]';
  return (
    <div className="rounded-md border border-[var(--v2-border-base)] px-2.5 py-2">
      <p className="text-[11px] text-[var(--v2-text-muted)]">{label}</p>
      <p className={`mt-0.5 font-mono text-sm ${color}`}>{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--v2-border-base)] py-1.5 last:border-b-0">
      <dt className="text-xs text-[var(--v2-text-muted)]">{label}</dt>
      <dd className="max-w-[60%] truncate text-right font-mono text-xs text-[var(--v2-text-base)]">{value}</dd>
    </div>
  );
}

export function AdminSystemPage() {
  const { showToast } = useToast();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [capacity, setCapacity] = useState<StudioCapacity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [swStatus, setSwStatus] = useState('memeriksa...');
  const [cacheKeys, setCacheKeys] = useState<string[]>([]);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthResult, capacityResult] = await Promise.all([
        api.health(),
        api.studioCapacity(),
      ]);
      setHealth(healthResult);
      setCapacity(capacityResult.capacity);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Status sistem tidak dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    const inspect = async () => {
      const keys = 'caches' in window ? await caches.keys() : [];
      if (!cancelled) setCacheKeys(keys);
      if (!('serviceWorker' in navigator)) {
        if (!cancelled) setSwStatus('tidak didukung');
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!cancelled) {
        setSwStatus(
          registration?.active
            ? 'aktif'
            : registration
              ? 'menunggu aktivasi'
              : 'belum terdaftar',
        );
      }
    };
    void inspect().catch(() => {
      if (!cancelled) setSwStatus('tidak tersedia');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const clearCaches = async () => {
    setClearing(true);
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      }
      showToast(`${keys.length} cache dibersihkan. Memuat ulang...`, 'success');
      window.setTimeout(() => window.location.reload(), 700);
    } catch {
      showToast('Gagal membersihkan cache browser.', 'error');
      setClearing(false);
    }
  };

  const copyDiagnostics = async () => {
    const text = [
      `in.torma ${health?.build?.version ?? buildInfo.version} (${health?.build?.commit ?? buildInfo.commit})`,
      `mode=${health?.build?.mode ?? buildInfo.mode} node=${health?.build?.node ?? '-'}`,
      `health.ok=${health?.ok} db=${health?.db} latency=${health?.latencyMs}ms`,
      `midtrans=${health?.gateways?.midtrans} wa=${health?.gateways?.wa} drive=${health?.gateways?.drive}`,
      `antrean=${capacity?.active} terlambat=${capacity?.overdue} beban=${capacity?.loadPercent}%`,
      `client=${buildInfo.version}/${buildInfo.commit} ${buildInfo.builtAt}`,
      `sw=${swStatus} cache=${cacheKeys.length}`,
    ].join('\n');
    const result = await copyText(text);
    if (result.ok) {
      showToast('Diagnostik disalin.', 'success');
    } else {
      showToast(copyFailureMessage('diagnostik', result), 'error');
    }
  };

  const toneClass =
    capacity?.tone === 'padat'
      ? 'text-[var(--v2-danger-fg)]'
      : capacity?.tone === 'seimbang'
        ? 'text-[var(--v2-warning-fg)]'
        : 'text-[var(--v2-success-fg)]';

  return (
    <AdminShell
      active="system"
      title="Sistem & Kapasitas"
      actions={
        <div className="flex items-center gap-2">
          <AppLink
            href="/admin/integrations"
            className="oc-btn oc-btn-neutral hidden h-9 sm:inline-flex"
          >
            Integrasi &amp; API
          </AppLink>
          <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Muat ulang</span>
          </Button>
        </div>
      }
    >
      <div className="mx-auto w-full max-w-5xl space-y-4">
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3.5">
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-danger-fg)]" />
            <div className="min-w-0 text-xs">
              <p className="font-medium text-[var(--v2-danger-fg)]">Status sistem gagal dimuat</p>
              <p className="mt-0.5 text-[var(--v2-text-muted)]">{error}</p>
            </div>
          </div>
        )}

        {!health && loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-52 animate-pulse rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]" />
            ))}
          </div>
        ) : health ? (
          <>
            <div
              className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[6px] border-[0.5px] px-3.5 py-2.5 text-xs ${
                health.ok
                  ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                  : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
              }`}
            >
              {health.ok ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
              <span className="font-medium">{health.ok ? 'Semua sistem inti sehat' : 'Database sedang tidak sehat'}</span>
              <span className="text-[var(--v2-text-muted)]">diperiksa {dateTime(health.time)}</span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
                <div className="flex items-center gap-2">
                  <Cpu className="size-4 text-[var(--v2-text-muted)]" />
                  <h2 className="text-sm font-semibold">Build & runtime</h2>
                </div>
                <dl className="mt-3">
                  <Row label="Versi" value={`${health.build?.version ?? buildInfo.version} (${health.build?.commit ?? buildInfo.commit})`} />
                  <Row label="Bundler" value={health.build?.bundler ?? 'vite'} />
                  <Row label="Mode" value={health.build?.mode ?? '—'} />
                  <Row label="Dibangun" value={health.build?.builtAt ? dateTime(health.build.builtAt) : '—'} />
                  <Row label="Node" value={health.build?.node ?? '—'} />
                  <Row label="Uptime proses" value={health.build?.uptimeSec != null ? duration(health.build.uptimeSec) : '—'} />
                </dl>
              </section>

              <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
                <div className="flex items-center gap-2">
                  <Database className="size-4 text-[var(--v2-text-muted)]" />
                  <h2 className="text-sm font-semibold">Database & gateway</h2>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Metric label="Driver" value={health.db} />
                  <Metric
                    label="Latensi"
                    value={`${health.latencyMs} ms`}
                    tone={health.latencyMs > 800 ? 'danger' : health.latencyMs > 300 ? 'warn' : 'ok'}
                  />
                </div>
                <div className="mt-2 space-y-2">
                  <Gateway label="Midtrans" ok={Boolean(health.gateways?.midtrans)} detail={health.gateways?.midtransEnv} />
                  <Gateway label="WhatsApp" ok={Boolean(health.gateways?.wa)} detail={health.gateways?.waProvider || undefined} />
                  <Gateway label="Google Drive" ok={Boolean(health.gateways?.drive)} />
                </div>
              </section>

              <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="size-4 text-[var(--v2-text-muted)]" />
                    <h2 className="text-sm font-semibold">Kapasitas studio</h2>
                  </div>
                  {capacity && (
                    <span className={`text-[11px] font-medium ${toneClass}`}>{capacity.tone}</span>
                  )}
                </div>
                {capacity ? (
                  <>
                    <div className="mt-3 flex items-end justify-between gap-2">
                      <div>
                        <p className="font-mono text-2xl font-semibold leading-none">{capacity.loadPercent}%</p>
                        <p className="mt-1 text-[11px] text-[var(--v2-text-muted)]">beban dari kapasitas harian</p>
                      </div>
                      <p className="text-right text-xs text-[var(--v2-text-muted)]">
                        {capacity.active} pesanan aktif<br />
                        {capacity.backlogDays} hari antrean
                      </p>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
                      <div
                        className={`h-full rounded-[2px] ${
                          capacity.tone === 'padat'
                            ? 'bg-[var(--v2-danger-fg)]'
                            : capacity.tone === 'seimbang'
                              ? 'bg-[var(--v2-warning-fg)]'
                              : 'bg-[var(--v2-success-fg)]'
                        }`}
                        style={{ width: `${Math.min(100, capacity.loadPercent)}%` }}
                      />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Metric label="Terlambat" value={String(capacity.overdue)} danger={capacity.overdue > 0} />
                      <Metric label="Jatuh tempo hari ini" value={String(capacity.dueToday)} />
                      <Metric label="3 hari ke depan" value={String(capacity.dueSoon)} />
                      <Metric label="Selesai 14 hari" value={String(capacity.completedRecent)} />
                    </div>
                    <p className="mt-2 text-[11px] text-[var(--v2-text-muted)]">
                      Laju nyata {capacity.throughputPerDay}/hari
                      {capacity.belowPlan ? ' - di bawah rencana, cek beban tim.' : '.'}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-xs text-[var(--v2-text-muted)]">Data kapasitas belum tersedia.</p>
                )}
              </section>

              <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
                <div className="flex items-center gap-2">
                  <HardDrive className="size-4 text-[var(--v2-text-muted)]" />
                  <h2 className="text-sm font-semibold">PWA & cache</h2>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Metric label="Service worker" value={swStatus} />
                  <Metric label="Cache tersimpan" value={`${cacheKeys.length} entri`} />
                </div>
                {cacheKeys.length > 0 && (
                  <p className="mt-2 truncate font-mono text-[11px] text-[var(--v2-text-muted)]" title={cacheKeys.join(', ')}>
                    {cacheKeys.slice(0, 3).join(' · ')}
                    {cacheKeys.length > 3 ? ` · +${cacheKeys.length - 3}` : ''}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void copyDiagnostics()}>
                    <Copy className="size-3.5" /> Salin diagnostik
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void clearCaches()} disabled={clearing}>
                    <Trash2 className="size-3.5" /> {clearing ? 'Membersihkan...' : 'Bersihkan cache'}
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-[var(--v2-text-muted)]">
                  Bersihkan cache setelah deploy besar bila aset lama masih tampil.
                </p>
              </section>
            </div>

            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--v2-text-muted)]">
              <Wifi className="size-3" />
              Klien {buildInfo.version} ({buildInfo.commit}) dibangun {dateTime(buildInfo.builtAt)}{' '}
              dengan Vite {buildInfo.mode === 'api' ? 'server' : 'web'}.
            </p>
          </>
        ) : null}
      </div>
    </AdminShell>
  );
}
