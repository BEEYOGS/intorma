'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, RefreshCw, Search } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { tanggalJam } from '../../../src/lib/format';
import type { AuditEntry } from '../../../src/lib/types';

interface IntegrationsData {
  siteUrl: string;
  database: { driver: string; ok: boolean; latencyMs: number };
  whatsapp: { configured: boolean; provider: string };
  midtrans: { enabled: boolean; production: boolean; mismatch?: boolean };
  drive: { enabled: boolean };
  security: { cronConfigured: boolean; vapidConfigured: boolean; adminPasswordEnabled: boolean };
}

interface DriveProbeState {
  ok: boolean;
  configured: boolean;
  authMode: string;
  folderId: string | null;
  folderName: string | null;
  latencyMs: number;
  error?: string;
}

interface GowaPanelState {
  status?: {
    configured: boolean;
    provider: string;
    reachable: boolean;
    sessionStatus: string | null;
    device: string | null;
    latencyMs: number;
    error?: string;
  };
  qr?: {
    ok: boolean;
    configured: boolean;
    qrLink: string | null;
    qrDurationSec: number | null;
    device: string;
    message?: string;
  };
}

export default function AdminSistemPage() {
  const [diag, setDiag] = useState<IntegrationsData | null>(null);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');
  const [backingUp, setBackingUp] = useState(false);
  const [driveProbe, setDriveProbe] = useState<DriveProbeState | null>(null);
  const [probingDrive, setProbingDrive] = useState(false);
  const [gowaPanel, setGowaPanel] = useState<GowaPanelState | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);

  const checkDrive = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setUnauthorized(true);
      setError('Sesi admin belum aktif. Masuk terlebih dahulu.');
      return;
    }
    setProbingDrive(true);
    setError('');
    try {
      const res = await fetch('/api/admin/drive/check', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memeriksa Drive.');
      }
      if (!res.ok) throw new Error(`Gagal memeriksa Google Drive (HTTP ${res.status}).`);
      setDriveProbe((await res.json()) as DriveProbeState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setProbingDrive(false);
    }
  }, []);

  const loadGowaQr = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setUnauthorized(true);
      setError('Sesi admin belum aktif. Masuk terlebih dahulu.');
      return;
    }
    setLoadingQr(true);
    setError('');
    try {
      const res = await fetch('/api/admin/wa/gowa/qr', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memuat QR GoWA.');
      }
      if (!res.ok) throw new Error(`Gagal memuat status/QR GoWA (HTTP ${res.status}).`);
      setGowaPanel((await res.json()) as GowaPanelState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setLoadingQr(false);
    }
  }, []);

  const downloadBackup = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setUnauthorized(true);
      setError('Sesi admin belum aktif. Masuk terlebih dahulu.');
      return;
    }
    setBackingUp(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk mengunduh backup.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `Gagal mengekspor backup (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `intorma-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Backup JSON database berhasil diunduh.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor backup database.');
    } finally {
      setBackingUp(false);
    }
  }, []);

  const load = useCallback(async () => {
    const token = getNextAdminToken();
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
      const headers = { authorization: `Bearer ${token}` };
      const [intRes, audRes] = await Promise.all([
        fetch('/api/admin/integrations', { headers }),
        fetch('/api/admin/audits?limit=120', { headers }),
      ]);
      if (intRes.status === 401 || intRes.status === 403 || audRes.status === 401 || audRes.status === 403) {
        setUnauthorized(true);
        setError('Akses diagnostik & audit membutuhkan sesi OWNER/ADMIN aktif.');
      }
      if (intRes.ok) {
        setDiag((await intRes.json()) as IntegrationsData);
      }
      if (audRes.ok) {
        const json = (await audRes.json().catch(() => ({}))) as { audits?: AuditEntry[] };
        setAudits(Array.isArray(json.audits) ? json.audits : []);
      } else if (audRes.status !== 401 && audRes.status !== 403) {
        setError(`Gagal memuat audit log (HTTP ${audRes.status}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status sistem.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredAudits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return audits;
    return audits.filter((a) =>
      `${a.actor} ${a.action} ${a.target} ${a.detail}`.toLowerCase().includes(q),
    );
  }, [audits, query]);

  const cards = diag
    ? [
        {
          label: 'Database',
          value: diag.database.driver.toUpperCase(),
          hint: `${diag.database.latencyMs} ms`,
          ok: diag.database.ok,
        },
        {
          label: 'WhatsApp',
          value: diag.whatsapp.provider.toUpperCase(),
          hint: diag.whatsapp.configured ? 'Aktif' : 'Belum diset',
          ok: diag.whatsapp.configured,
        },
        {
          label: 'Midtrans',
          value: diag.midtrans.enabled
            ? diag.midtrans.production
              ? 'PRODUCTION'
              : 'SANDBOX'
            : 'MANUAL',
          hint: diag.midtrans.mismatch
            ? 'KEY MISMATCH!'
            : diag.midtrans.enabled
              ? 'Aktif'
              : 'Transfer manual',
          ok: diag.midtrans.enabled && !diag.midtrans.mismatch,
        },
        {
          label: 'Google Drive',
          value: diag.drive.enabled ? 'TERHUBUNG' : 'OPSIONAL',
          hint: diag.drive.enabled ? 'Resumable upload' : 'Fallback link',
          ok: diag.drive.enabled,
        },
        {
          label: 'Web Push',
          value: diag.security.vapidConfigured ? 'AKTIF' : 'OFFLINE',
          hint: 'VAPID',
          ok: diag.security.vapidConfigured,
        },
        {
          label: 'Cron Scheduler',
          value: diag.security.cronConfigured ? 'TERKUNCI' : 'LOKAL',
          hint: 'CRON_SECRET',
          ok: diag.security.cronConfigured,
        },
      ]
    : [];

  return (
    <NextAdminShell title="Sistem & Audit">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Sistem, Gateway &amp; Audit Log
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Diagnostik koneksi real-time dan jejak audit aktivitas sensitif.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={backingUp}
            onClick={() => void downloadBackup()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Uji Ulang
          </button>
        </div>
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

      {cards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <div key={c.label} className="oc-card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                  {c.label}
                </p>
                <span
                  className={`size-2 rounded-[2px] ${
                    c.ok ? 'bg-[var(--v2-success-fg)]' : 'bg-[var(--v2-text-faint)]'
                  }`}
                />
              </div>
              <p className="mt-1 font-mono text-base font-semibold text-[var(--v2-text-base)]">
                {c.value}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-[var(--v2-text-muted)]">{c.hint}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="oc-card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                Uji Koneksi Google Drive
              </h2>
              <p className="text-xs text-[var(--v2-text-muted)]">
                Verifikasi token OAuth / Service Account &amp; izin baca folder.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void checkDrive()}
              disabled={probingDrive}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium disabled:opacity-60"
            >
              {probingDrive ? 'Menguji…' : 'Uji Drive'}
            </button>
          </div>
          {driveProbe && (
            <div className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-xs">
              <p
                className={
                  driveProbe.ok
                    ? 'font-semibold tabular-nums text-[var(--v2-success-fg)]'
                    : 'font-semibold tabular-nums text-[var(--v2-warning-fg)]'
                }
              >
                {driveProbe.ok ? 'Terhubung & aman' : 'Perlu perhatian'} ·{' '}
                {driveProbe.authMode.toUpperCase()} ({driveProbe.latencyMs} ms)
              </p>
              {driveProbe.folderName && (
                <p className="text-[var(--v2-text-muted)]">
                  Folder:{' '}
                  <span className="font-mono text-[var(--v2-text-base)]">
                    {driveProbe.folderName}
                  </span>
                </p>
              )}
              {driveProbe.error && (
                <p className="text-[var(--v2-danger-fg)]">{driveProbe.error}</p>
              )}
            </div>
          )}
        </section>

        <section className="oc-card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                WhatsApp GoWA{gowaPanel?.status?.device ? ` (${gowaPanel.status.device})` : ''}
              </h2>
              <p className="text-xs text-[var(--v2-text-muted)]">
                Cek status device &amp; ambil QR login pairing GoWA.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/admin/integrations"
                className="oc-btn oc-btn-neutral inline-flex min-h-9 items-center rounded-[4px] px-3 text-xs"
              >
                Integrasi &amp; API
              </Link>
              <button
                type="button"
                onClick={() => void loadGowaQr()}
                disabled={loadingQr}
                className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-60"
              >
                {loadingQr ? 'Memuat…' : 'Ambil QR Login'}
              </button>
            </div>
          </div>
          {gowaPanel && (
            <div className="space-y-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-xs">
              <p className="text-[var(--v2-text-muted)]">
                Provider aktif:{' '}
                <strong className="font-mono uppercase text-[var(--v2-text-base)]">
                  {gowaPanel.status?.provider ?? '-'}
                </strong>{' '}
                · Status:{' '}
                <strong className="font-mono uppercase text-[var(--v2-text-base)]">
                  {gowaPanel.status?.sessionStatus ?? 'offline'}
                </strong>
              </p>
              {gowaPanel.qr?.qrLink ? (
                <div className="space-y-2 pt-1">
                  <img
                    src={gowaPanel.qr.qrLink}
                    alt="QR Login WhatsApp GoWA"
                    className="mx-auto size-48 rounded-[6px] bg-white p-2"
                  />
                  <p className="text-center text-[11px] tabular-nums text-[var(--v2-text-muted)]">
                    Scan dari WhatsApp HP (Perangkat Tertaut) · Nomor: {gowaPanel.qr.device}
                  </p>
                </div>
              ) : (
                <p className="text-[var(--v2-text-faint)]">
                  {gowaPanel.qr?.message || gowaPanel.status?.error}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
            Audit Log ({filteredAudits.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-faint)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter aksi / aktor…"
              className="oc-input h-9 w-full rounded-[4px] pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              <tr>
                <th className="px-3.5 py-2.5">Waktu</th>
                <th className="px-3.5 py-2.5">Aktor</th>
                <th className="px-3.5 py-2.5">Aksi</th>
                <th className="px-3.5 py-2.5">Target</th>
                <th className="px-3.5 py-2.5">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-muted)]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-3.5 py-6 text-center text-[var(--v2-text-muted)]">
                    Memuat catatan audit…
                  </td>
                </tr>
              ) : filteredAudits.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3.5 py-6 text-center text-[var(--v2-text-faint)]">
                    Belum ada catatan audit.
                  </td>
                </tr>
              ) : (
                filteredAudits.map((a) => (
                  <tr key={a.id} className="hover:bg-[var(--v2-row-hover)]">
                    <td className="whitespace-nowrap px-3.5 py-2 tabular-nums text-[var(--v2-text-faint)]">
                      {tanggalJam(a.created_at)}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-[var(--v2-text-base)]">{a.actor}</td>
                    <td className="px-3.5 py-2 font-mono font-medium text-[var(--v2-text-base)]">
                      {a.action}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-[var(--v2-text-muted)]">
                      {a.target}
                    </td>
                    <td className="px-3.5 py-2 text-[var(--v2-text-muted)]">{a.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </NextAdminShell>
  );
}
