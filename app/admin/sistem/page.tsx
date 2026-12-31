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
  const [driveProbe, setDriveProbe] = useState<DriveProbeState | null>(null);
  const [probingDrive, setProbingDrive] = useState(false);
  const [gowaPanel, setGowaPanel] = useState<GowaPanelState | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);

  const checkDrive = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setError('Sesi admin belum aktif. Silakan masuk di /admin/login.');
      return;
    }
    setProbingDrive(true);
    setError('');
    try {
      const res = await fetch('/api/admin/drive/check', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setDriveProbe((await res.json()) as DriveProbeState);
      } else {
        setError(`Gagal memeriksa Google Drive (HTTP ${res.status}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setProbingDrive(false);
    }
  }, []);

  const loadGowaQr = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setError('Sesi admin belum aktif. Silakan masuk di /admin/login.');
      return;
    }
    setLoadingQr(true);
    setError('');
    try {
      const res = await fetch('/api/admin/wa/gowa/qr', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setGowaPanel((await res.json()) as GowaPanelState);
      } else {
        setError(`Gagal memuat status/QR GoWA (HTTP ${res.status}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setLoadingQr(false);
    }
  }, []);

  const load = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setError('Sesi admin belum aktif. Silakan masuk di /admin/login.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const headers = { authorization: `Bearer ${token}` };
      const [intRes, audRes] = await Promise.all([
        fetch('/api/admin/integrations', { headers }),
        fetch('/api/admin/audits?limit=120', { headers }),
      ]);
      if (intRes.ok) setDiag((await intRes.json()) as IntegrationsData);
      if (audRes.ok) {
        const json = (await audRes.json()) as { audits?: AuditEntry[] };
        setAudits(json.audits ?? []);
      } else {
        setError('Akses diagnostik & audit membutuhkan role OWNER/ADMIN.');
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
    return audits.filter((a) => `${a.actor} ${a.action} ${a.target} ${a.detail}`.toLowerCase().includes(q));
  }, [audits, query]);

  const cards = diag
    ? [
        { label: 'Database', value: diag.database.driver.toUpperCase(), hint: `${diag.database.latencyMs} ms`, ok: diag.database.ok },
        { label: 'WhatsApp', value: diag.whatsapp.provider.toUpperCase(), hint: diag.whatsapp.configured ? 'Aktif' : 'Belum diset', ok: diag.whatsapp.configured },
        { label: 'Midtrans', value: diag.midtrans.enabled ? (diag.midtrans.production ? 'PRODUCTION' : 'SANDBOX') : 'MANUAL', hint: diag.midtrans.mismatch ? 'KEY MISMATCH!' : diag.midtrans.enabled ? 'Aktif' : 'Transfer manual', ok: diag.midtrans.enabled && !diag.midtrans.mismatch },
        { label: 'Google Drive', value: diag.drive.enabled ? 'TERHUBUNG' : 'OPSIONAL', hint: diag.drive.enabled ? 'Resumable upload' : 'Fallback link', ok: diag.drive.enabled },
        { label: 'Web Push', value: diag.security.vapidConfigured ? 'AKTIF' : 'OFFLINE', hint: 'VAPID', ok: diag.security.vapidConfigured },
        { label: 'Cron Scheduler', value: diag.security.cronConfigured ? 'TERKUNCI' : 'LOKAL', hint: 'CRON_SECRET', ok: diag.security.cronConfigured },
      ]
    : [];

  return (
    <NextAdminShell title="Sistem & Audit">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sistem, Gateway &amp; Audit Log</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Diagnostik koneksi real-time dan jejak audit aktivitas sensitif.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/admin/backup"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Backup JSON
          </a>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Uji Ulang
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      {cards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <div key={c.label} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                  {c.label}
                </p>
                <span
                  className={`size-2 rounded-full ${c.ok ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'}`}
                />
              </div>
              <p className="mt-1 font-mono text-base font-semibold">{c.value}</p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{c.hint}</p>
            </div>
          ))}
        </div>
      )}

      {/* Panel Diagnostik Google Drive & WhatsApp GoWA */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Uji Koneksi Google Drive</h2>
              <p className="text-xs text-[var(--text-muted)]">Verifikasi token OAuth / Service Account &amp; izin baca folder.</p>
            </div>
            <button
              type="button"
              onClick={() => void checkDrive()}
              disabled={probingDrive}
              className="min-h-10 cursor-pointer rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)] disabled:opacity-60"
            >
              {probingDrive ? 'Menguji…' : 'Uji Drive'}
            </button>
          </div>
          {driveProbe && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-xs space-y-1">
              <p className={driveProbe.ok ? 'font-semibold text-[var(--success-fg)]' : 'font-semibold text-[var(--warning-fg)]'}>
                {driveProbe.ok ? 'Terhubung & aman' : 'Perlu perhatian'} · {driveProbe.authMode.toUpperCase()} ({driveProbe.latencyMs} ms)
              </p>
              {driveProbe.folderName && (
                <p className="text-[var(--text-secondary)]">Folder: <span className="font-mono">{driveProbe.folderName}</span></p>
              )}
              {driveProbe.error && <p className="text-[var(--danger-fg)]">{driveProbe.error}</p>}
            </div>
          )}
        </section>

        <section className="oc-card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                WhatsApp GoWA{gowaPanel?.status?.device ? ` (${gowaPanel.status.device})` : ''}
              </h2>
              <p className="text-xs text-[var(--v2-text-muted)]">Cek status device &amp; ambil QR login pairing GoWA.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/admin/integrations" className="oc-btn oc-btn-neutral min-h-10 text-xs">
                Integrasi &amp; API
              </Link>
              <button
                type="button"
                onClick={() => void loadGowaQr()}
                disabled={loadingQr}
                className="oc-btn oc-btn-primary min-h-10 cursor-pointer text-xs disabled:opacity-60"
              >
                {loadingQr ? 'Memuat…' : 'Ambil QR Login'}
              </button>
            </div>
          </div>
          {gowaPanel && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-xs space-y-2">
              <p className="text-[var(--text-secondary)]">
                Provider aktif: <strong className="font-mono uppercase">{gowaPanel.status?.provider ?? '-'}</strong> · Status:{' '}
                <strong className="font-mono uppercase">{gowaPanel.status?.sessionStatus ?? 'offline'}</strong>
              </p>
              {gowaPanel.qr?.qrLink ? (
                <div className="space-y-2 pt-1">
                  <img
                    src={gowaPanel.qr.qrLink}
                    alt="QR Login WhatsApp GoWA"
                    className="mx-auto size-48 rounded-md bg-white p-2"
                  />
                  <p className="text-center text-[11px] text-[var(--text-muted)]">
                    Scan dari WhatsApp HP (Perangkat Tertaut) · Nomor: {gowaPanel.qr.device}
                  </p>
                </div>
              ) : (
                <p className="text-[var(--text-muted)]">{gowaPanel.qr?.message || gowaPanel.status?.error}</p>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Audit Log ({filteredAudits.length})</h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter aksi / aktor…"
              className="min-h-9 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2.5">Waktu</th>
                <th className="px-3 py-2.5">Aktor</th>
                <th className="px-3 py-2.5">Aksi</th>
                <th className="px-3 py-2.5">Target</th>
                <th className="px-3 py-2.5">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredAudits.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[var(--text-muted)]">
                    Belum ada catatan audit.
                  </td>
                </tr>
              ) : (
                filteredAudits.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-[var(--text-muted)]">
                      {tanggalJam(a.created_at)}
                    </td>
                    <td className="px-3 py-2 font-mono">{a.actor}</td>
                    <td className="px-3 py-2 font-mono font-medium">{a.action}</td>
                    <td className="px-3 py-2 font-mono text-[var(--text-muted)]">{a.target}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{a.detail}</td>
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
