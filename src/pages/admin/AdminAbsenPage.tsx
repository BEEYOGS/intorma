import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  RefreshCw,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Select } from '../../components/ui/Input';
import { DateTimePicker } from '../../components/ui/DatePicker';
import { adminFetch } from '../../lib/api';
import { AppLink, useApp } from '../../lib/router';
import { tanggalJam } from '../../lib/format';

type EventType = 'clock_in' | 'clock_out' | 'break_start' | 'break_end';

interface MyAttendanceData {
  linked: boolean;
  employee: {
    id: string;
    employee_code: string;
    full_name: string;
    department: string;
    position_title: string;
    employment_type: string;
  } | null;
  todayDateWib: string;
  todayStatus: 'belum_masuk' | 'sudah_masuk' | 'istirahat' | 'sudah_pulang';
  lateToleranceMinutes: number;
  schedule?: {
    shiftStartTime: string;
    shiftEndTime: string;
    breakDurationMinutes: number;
    lateToleranceMinutes: number;
  };
  todaySummary?: {
    actualBreakMinutes: number;
    breakCount: number;
    breakOverMinutes: number;
    netWorkMinutes: number;
  };
  events: Array<{
    id: string;
    event_type: EventType;
    event_at: string;
    source: string;
    note: string;
  }>;
  adjustments: Array<{
    id: string;
    event_type: EventType;
    adjusted_event_at: string;
    reason: string;
    status: string;
  }>;
}

const EVENT_LABEL: Record<EventType, string> = {
  clock_in: 'Masuk kerja',
  break_start: 'Mulai istirahat',
  break_end: 'Selesai istirahat',
  clock_out: 'Pulang kerja',
};

const STATUS_META = {
  belum_masuk: {
    label: 'Belum absen masuk',
    tone: 'border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]',
  },
  sudah_masuk: {
    label: 'Sedang bekerja',
    tone: 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]',
  },
  istirahat: {
    label: 'Sedang istirahat',
    tone: 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]',
  },
  sudah_pulang: {
    label: 'Selesai shift hari ini',
    tone: 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]',
  },
} as const;

function formatWibClock(now: Date): string {
  const wib = new Date(now.getTime() + 7 * 3600_000);
  return wib.toISOString().slice(11, 19) + ' WIB';
}

function formatCutoffWib(shiftStart: string, toleranceMinutes: number): string {
  const [h, m] = shiftStart.split(':').map((n) => Number.parseInt(n, 10));
  const total = (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0) + toleranceMinutes;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} jam ${m} mnt` : `${m} mnt`;
}

export function AdminAbsenPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<MyAttendanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [note, setNote] = useState('');
  const [now, setNow] = useState(() => new Date());

  const [showAdj, setShowAdj] = useState(false);
  const [adjType, setAdjType] = useState<EventType>('clock_in');
  const [adjTime, setAdjTime] = useState(() => `${new Date().toISOString().slice(0, 10)}T08:00`);
  const [adjReason, setAdjReason] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/ops/me/attendance', undefined, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as MyAttendanceData & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat status absensi (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status absensi.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const clock = async (eventType: EventType) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await adminFetch(
        '/api/admin/ops/me/attendance',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ eventType, note }),
        },
        () => navigate('/admin/login'),
      );
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        attendanceCheck?: {
          isLate: boolean;
          lateMinutes: number;
          isEarlyLeave?: boolean;
          earlyLeaveMinutes?: number;
        };
      };
      if (!res.ok) {
        setError(json.error || 'Gagal mencatat kehadiran.');
        return;
      }
      let extra = '';
      if (eventType === 'clock_in') {
        extra = json.attendanceCheck?.isLate
          ? ` (terlambat ${json.attendanceCheck.lateMinutes} menit)`
          : ' (tepat waktu)';
      } else if (eventType === 'clock_out' && json.attendanceCheck?.isEarlyLeave) {
        extra = ` (lebih awal ${json.attendanceCheck.earlyLeaveMinutes} menit)`;
      }
      setNotice(`Berhasil mencatat ${EVENT_LABEL[eventType].toLowerCase()}${extra}.`);
      setNote('');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await adminFetch(
        '/api/admin/ops/me/attendance/adjustments',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            eventType: adjType,
            adjustedEventAt: new Date(adjTime).toISOString(),
            reason: adjReason,
          }),
        },
        () => navigate('/admin/login'),
      );
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Gagal mengajukan koreksi.');
        return;
      }
      setNotice('Pengajuan koreksi tersimpan. Riwayat asli tetap utuh.');
      setAdjReason('');
      setShowAdj(false);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const schedule = data?.schedule ?? {
    shiftStartTime: '08:00',
    shiftEndTime: '17:00',
    breakDurationMinutes: 90,
    lateToleranceMinutes: data?.lateToleranceMinutes ?? 10,
  };
  const summary = data?.todaySummary ?? {
    actualBreakMinutes: 0,
    breakCount: 0,
    breakOverMinutes: 0,
    netWorkMinutes: 0,
  };
  const statusMeta = STATUS_META[data?.todayStatus ?? 'belum_masuk'];
  const status = data?.todayStatus ?? 'belum_masuk';

  return (
    <AdminShell
      active="absen"
      title="Absen Saya"
      actions={
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-xs font-medium hover:border-[var(--v2-border-strong)]"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Segarkan</span>
        </button>
      }
    >
      <div className="mx-auto max-w-2xl space-y-5">
        <section className="relative overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--v2-text-accent)]/80 to-transparent"
          />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--v2-text-muted)]">
                <Clock3 className="size-3.5 text-[var(--v2-text-accent)]" aria-hidden="true" />
                Absensi Mandiri · {data?.todayDateWib ?? new Date().toISOString().slice(0, 10)}
              </p>
              <p className="mt-2 font-display text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                {formatWibClock(now)}
              </p>
              <p className="mt-1.5 text-xs text-[var(--v2-text-muted)]">
                Jadwal: <strong className="font-mono text-[var(--v2-text-muted)]">{schedule.shiftStartTime}–{schedule.shiftEndTime} WIB</strong>
                {' · '}Istirahat <strong className="font-mono text-[var(--v2-text-muted)]">{schedule.breakDurationMinutes} mnt</strong>
                {' · '}Batas telat <strong className="font-mono text-[var(--v2-text-muted)]">{formatCutoffWib(schedule.shiftStartTime, schedule.lateToleranceMinutes)}</strong>
              </p>
            </div>
            <span className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium ${statusMeta.tone}`}>
              {statusMeta.label}
            </span>
          </div>

          {notice && (
            <p role="status" className="mt-4 flex items-center gap-2 rounded-lg border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3.5 py-2.5 text-xs text-[var(--v2-success-fg)]">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 flex items-center gap-2 rounded-lg border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--v2-danger-fg)]">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          {loading && !data ? (
            <div className="mt-5 h-24 animate-pulse rounded-lg bg-[var(--v2-bg-deep)]" />
          ) : !data?.linked || !data.employee ? (
            <div className="mt-5 space-y-3 rounded-lg border border-dashed border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] p-4 text-xs">
              <p className="font-semibold text-[var(--v2-text-base)]">
                Akun login ini belum ditautkan ke data karyawan.
              </p>
              <p className="leading-relaxed text-[var(--v2-text-muted)]">
                Minta Owner menautkan username akun Anda pada menu <strong>HR &amp; Payroll → Karyawan</strong> agar Anda bisa langsung absen masuk, istirahat, dan pulang dari halaman ini.
              </p>
              <AppLink
                href="/admin/hr"
                className="inline-flex min-h-9 items-center rounded-lg border border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] px-3 font-medium text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-02)]"
              >
                Buka HR &amp; Payroll →
              </AppLink>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-4 py-3 text-xs">
                  <p className="font-semibold text-[var(--v2-text-base)]">
                    {data.employee.full_name} <span className="font-mono font-normal text-[var(--v2-text-muted)]">· {data.employee.employee_code}</span>
                  </p>
                  <p className="mt-0.5 text-[var(--v2-text-muted)]">
                    {data.employee.position_title || 'Staf'} · {data.employee.department || 'Operasional'}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-4 py-3 text-xs">
                  <p className="flex justify-between gap-2">
                    <span className="text-[var(--v2-text-muted)]">Istirahat hari ini</span>
                    <strong className={`font-mono ${summary.breakOverMinutes > 0 ? 'text-[var(--v2-warning-fg)]' : 'text-[var(--v2-text-base)]'}`}>
                      {summary.actualBreakMinutes} / {schedule.breakDurationMinutes} mnt
                    </strong>
                  </p>
                  <p className="mt-1 flex justify-between gap-2">
                    <span className="text-[var(--v2-text-muted)]">Durasi kerja bersih</span>
                    <strong className="font-mono text-[var(--v2-text-base)]">{formatDuration(summary.netWorkMinutes)}</strong>
                  </p>
                </div>
              </div>

              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Catatan singkat (opsional, mis. tunda istirahat karena kejar SPK / kendala)"
                maxLength={200}
                className="min-h-11 w-full rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3.5 text-xs focus:border-[var(--v2-border-focus)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]/40"
              />

              {status === 'sudah_masuk' ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void clock('break_start')}
                    className="min-h-14 cursor-pointer rounded-lg border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-5 text-sm font-semibold text-[var(--v2-warning-fg)] transition-opacity disabled:opacity-60"
                  >
                    {busy ? 'Menyimpan…' : 'Mulai Istirahat'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void clock('clock_out')}
                    className="min-h-14 cursor-pointer rounded-lg border border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] px-5 text-sm font-semibold text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-02)] disabled:opacity-60"
                  >
                    {busy ? 'Menyimpan…' : 'Absen Pulang Kerja'}
                  </button>
                </div>
              ) : status === 'istirahat' ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void clock('break_end')}
                    className="min-h-14 cursor-pointer rounded-lg bg-[var(--v2-bg-button-contrast)] px-5 text-sm font-semibold text-[var(--v2-text-inverse)] disabled:opacity-60"
                  >
                    {busy ? 'Menyimpan…' : 'Selesai Istirahat'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void clock('clock_out')}
                    className="min-h-14 cursor-pointer rounded-lg border border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] px-5 text-sm font-semibold text-[var(--v2-text-base)] hover:bg-[var(--v2-bg-layer-02)] disabled:opacity-60"
                  >
                    {busy ? 'Menyimpan…' : 'Absen Pulang Kerja'}
                  </button>
                </div>
              ) : status === 'belum_masuk' ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void clock('clock_in')}
                  className="min-h-14 w-full cursor-pointer rounded-lg bg-[var(--v2-bg-button-contrast)] px-6 text-sm font-semibold text-[var(--v2-text-inverse)] transition-opacity disabled:opacity-60"
                >
                  {busy ? 'Menyimpan…' : 'Absen Masuk Kerja'}
                </button>
              ) : (
                <div
                  role="status"
                  className="flex min-h-14 items-center justify-center gap-2 rounded-lg border border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-5 text-center text-sm font-semibold text-[var(--v2-info-fg)]"
                >
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                  Absensi hari ini selesai — absen masuk hanya sekali per hari kerja.
                </div>
              )}
              <p className="text-center text-[11px] text-[var(--v2-text-muted)]">
                Istirahat bersifat fleksibel — tetap bisa absen pulang bila istirahat dilewati atau menyesuaikan kendala lapangan.
              </p>
            </div>
          )}
        </section>

        {data?.linked && (
          <section className="overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] ">
            <button
              type="button"
              aria-expanded={showAdj}
              onClick={() => setShowAdj((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between px-5 py-4 text-left text-xs font-semibold text-[var(--v2-text-base)]"
            >
              <span>Lupa absen atau kendala? Ajukan koreksi kehadiran</span>
              {showAdj ? <ChevronUp className="size-4 text-[var(--v2-text-muted)]" aria-hidden="true" /> : <ChevronDown className="size-4 text-[var(--v2-text-muted)]" aria-hidden="true" />}
            </button>
            {showAdj && (
              <form onSubmit={submitAdjustment} className="grid gap-2.5 border-t border-[var(--v2-border-base)] p-5 sm:grid-cols-2">
                <Select aria-label="Jenis koreksi" value={adjType} onChange={(e) => setAdjType(e.target.value as EventType)}>
                  <option value="clock_in">Masuk kerja</option>
                  <option value="break_start">Mulai istirahat</option>
                  <option value="break_end">Selesai istirahat</option>
                  <option value="clock_out">Pulang kerja</option>
                </Select>
                <DateTimePicker
                  aria-label="Waktu koreksi absensi"
                  value={adjTime}
                  onChange={setAdjTime}
                />
                <input
                  required
                  minLength={5}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Alasan koreksi (min 5 karakter)"
                  className="min-h-10 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-10 cursor-pointer rounded-lg border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-60 sm:col-span-2"
                >
                  Kirim Pengajuan Koreksi
                </button>
              </form>
            )}
          </section>
        )}

        {data?.linked && (
          <section className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5 text-xs">
            <h2 className="text-sm font-semibold">Riwayat Kehadiran Saya</h2>
            {(data.events ?? []).length === 0 ? (
              <p className="text-[var(--v2-text-muted)]">Belum ada catatan kehadiran.</p>
            ) : (
              <div className="divide-y divide-[var(--v2-border-base)]">
                {data.events.slice(0, 20).map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-medium text-[var(--v2-text-base)]">{EVENT_LABEL[ev.event_type] ?? ev.event_type}</span>
                      {ev.note && <span className="text-[var(--v2-text-muted)]"> — {ev.note}</span>}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--v2-text-muted)]">{tanggalJam(ev.event_at)}</span>
                  </div>
                ))}
              </div>
            )}
            {(data.adjustments ?? []).length > 0 && (
              <div className="space-y-1.5 border-t border-[var(--v2-border-base)] pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--v2-text-muted)]">Pengajuan Koreksi</p>
                {data.adjustments.slice(0, 10).map((adj) => (
                  <div key={adj.id} className="flex flex-wrap justify-between gap-2 text-[var(--v2-warning-fg)]">
                    <span>{EVENT_LABEL[adj.event_type] ?? adj.event_type} · {adj.reason}</span>
                    <span className="font-mono text-[10px]">{adj.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </AdminShell>
  );
}
