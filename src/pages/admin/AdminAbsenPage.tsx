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
import { adminFetch } from '../../lib/api';
import { AppLink, useApp } from '../../lib/router';
import { tanggalJam } from '../../lib/format';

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
  todayStatus: 'belum_masuk' | 'sudah_masuk' | 'sudah_pulang';
  lateToleranceMinutes: number;
  events: Array<{
    id: string;
    event_type: 'clock_in' | 'clock_out';
    event_at: string;
    source: string;
    note: string;
  }>;
  adjustments: Array<{
    id: string;
    event_type: 'clock_in' | 'clock_out';
    adjusted_event_at: string;
    reason: string;
    status: string;
  }>;
}

const STATUS_META = {
  belum_masuk: {
    label: 'Belum absen masuk',
    tone: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
  },
  sudah_masuk: {
    label: 'Sedang bekerja',
    tone: 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success-fg)]',
  },
  sudah_pulang: {
    label: 'Selesai shift hari ini',
    tone: 'border-[var(--info)]/40 bg-[var(--info)]/10 text-[var(--info-fg)]',
  },
} as const;

function formatWibClock(now: Date): string {
  const wib = new Date(now.getTime() + 7 * 3600_000);
  return wib.toISOString().slice(11, 19) + ' WIB';
}

function formatCutoffWib(toleranceMinutes: number): string {
  const total = 8 * 60 + toleranceMinutes;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm} WIB`;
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

  // Koreksi kehadiran
  const [showAdj, setShowAdj] = useState(false);
  const [adjType, setAdjType] = useState<'clock_in' | 'clock_out'>('clock_in');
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

  const clock = async (eventType: 'clock_in' | 'clock_out') => {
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
        attendanceCheck?: { isLate: boolean; lateMinutes: number; lateToleranceMinutes: number };
      };
      if (!res.ok) {
        setError(json.error || 'Gagal mencatat kehadiran.');
        return;
      }
      const lateInfo =
        eventType === 'clock_in' && json.attendanceCheck?.isLate
          ? ` (terlambat ${json.attendanceCheck.lateMinutes} menit)`
          : eventType === 'clock_in'
            ? ' (tepat waktu)'
            : '';
      setNotice(`Berhasil absen ${eventType === 'clock_in' ? 'masuk' : 'pulang'}${lateInfo}.`);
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

  const statusMeta = STATUS_META[data?.todayStatus ?? 'belum_masuk'];
  const nextAction: 'clock_in' | 'clock_out' = data?.todayStatus === 'sudah_masuk' ? 'clock_out' : 'clock_in';

  return (
    <AdminShell
      active="absen"
      title="Absen Saya"
      actions={
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium hover:border-[var(--border-strong)]"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Segarkan</span>
        </button>
      }
    >
      <div className="mx-auto max-w-2xl space-y-5">
        {/* Hero Clock Card */}
        <section className="relative overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/80 to-transparent"
          />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                <Clock3 className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                Absensi Mandiri · {data?.todayDateWib ?? new Date().toISOString().slice(0, 10)}
              </p>
              <p className="mt-2 font-display text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                {formatWibClock(now)}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Batas tepat waktu masuk: <strong className="font-mono text-[var(--text-secondary)]">{formatCutoffWib(data?.lateToleranceMinutes ?? 15)}</strong>
              </p>
            </div>
            <span className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium ${statusMeta.tone}`}>
              {statusMeta.label}
            </span>
          </div>

          {notice && (
            <p role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--success)]/40 bg-[var(--success)]/10 px-3.5 py-2.5 text-xs text-[var(--success-fg)]">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs text-[var(--danger-fg)]">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          {loading && !data ? (
            <div className="mt-5 h-24 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
          ) : !data?.linked || !data.employee ? (
            <div className="mt-5 space-y-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-4 text-xs">
              <p className="font-semibold text-[var(--text-primary)]">
                Akun login ini belum ditautkan ke data karyawan.
              </p>
              <p className="leading-relaxed text-[var(--text-secondary)]">
                Minta Owner menautkan username akun Anda pada menu <strong>HR &amp; Payroll → Karyawan</strong> agar Anda bisa langsung absen masuk dan pulang dari halaman ini.
              </p>
              <AppLink
                href="/admin/hr"
                className="inline-flex min-h-9 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] px-3 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                Buka HR &amp; Payroll →
              </AppLink>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 text-xs">
                <p className="font-semibold text-[var(--text-primary)]">
                  {data.employee.full_name} <span className="font-mono font-normal text-[var(--text-muted)]">· {data.employee.employee_code}</span>
                </p>
                <p className="mt-0.5 text-[var(--text-muted)]">
                  {data.employee.position_title || 'Staf'} · {data.employee.department || 'Operasional'}
                </p>
              </div>

              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Catatan singkat (opsional, mis. shift pagi / tugas luar)"
                maxLength={200}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
              />

              <button
                type="button"
                disabled={busy}
                onClick={() => void clock(nextAction)}
                className={`min-h-14 w-full cursor-pointer rounded-xl px-6 text-sm font-semibold transition-opacity disabled:opacity-60 ${
                  nextAction === 'clock_in'
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {busy ? 'Menyimpan…' : nextAction === 'clock_in' ? 'Absen Masuk Kerja' : 'Absen Pulang Kerja'}
              </button>
            </div>
          )}
        </section>

        {/* Koreksi kehadiran */}
        {data?.linked && (
          <section className="overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
            <button
              type="button"
              aria-expanded={showAdj}
              onClick={() => setShowAdj((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between px-5 py-4 text-left text-xs font-semibold text-[var(--text-primary)]"
            >
              <span>Lupa absen? Ajukan koreksi kehadiran</span>
              {showAdj ? <ChevronUp className="size-4 text-[var(--text-muted)]" aria-hidden="true" /> : <ChevronDown className="size-4 text-[var(--text-muted)]" aria-hidden="true" />}
            </button>
            {showAdj && (
              <form onSubmit={submitAdjustment} className="grid gap-2.5 border-t border-[var(--border)] p-5 sm:grid-cols-2">
                <Select aria-label="Jenis koreksi" value={adjType} onChange={(e) => setAdjType(e.target.value as typeof adjType)}>
                  <option value="clock_in">Masuk kerja</option>
                  <option value="clock_out">Pulang kerja</option>
                </Select>
                <input
                  required
                  type="datetime-local"
                  value={adjTime}
                  onChange={(e) => setAdjTime(e.target.value)}
                  className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
                <input
                  required
                  minLength={5}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Alasan koreksi (min 5 karakter)"
                  className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-10 cursor-pointer rounded-lg border border-[var(--border-strong)] px-4 text-xs font-semibold disabled:opacity-60 sm:col-span-2"
                >
                  Kirim Pengajuan Koreksi
                </button>
              </form>
            )}
          </section>
        )}

        {/* Riwayat pribadi */}
        {data?.linked && (
          <section className="space-y-3 rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-5 text-xs">
            <h2 className="text-sm font-semibold">Riwayat Kehadiran Saya</h2>
            {(data.events ?? []).length === 0 ? (
              <p className="text-[var(--text-muted)]">Belum ada catatan kehadiran.</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {data.events.slice(0, 20).map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-medium text-[var(--text-primary)]">
                        {ev.event_type === 'clock_in' ? 'Masuk kerja' : 'Pulang kerja'}
                      </span>
                      {ev.note && <span className="text-[var(--text-muted)]"> — {ev.note}</span>}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">{tanggalJam(ev.event_at)}</span>
                  </div>
                ))}
              </div>
            )}
            {(data.adjustments ?? []).length > 0 && (
              <div className="space-y-1.5 border-t border-[var(--border)] pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Pengajuan Koreksi</p>
                {data.adjustments.slice(0, 10).map((adj) => (
                  <div key={adj.id} className="flex flex-wrap justify-between gap-2 text-[var(--warning-fg)]">
                    <span>
                      {adj.event_type === 'clock_in' ? 'Masuk' : 'Pulang'} · {adj.reason}
                    </span>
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
