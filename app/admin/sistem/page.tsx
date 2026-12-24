'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { tanggalJam } from '../../../src/lib/format';
import type { AuditEntry } from '../../../src/lib/types';

interface IntegrationsData {
  siteUrl: string;
  database: { driver: string; ok: boolean; latencyMs: number };
  whatsapp: { configured: boolean; provider: string };
  midtrans: { enabled: boolean; production: boolean };
  drive: { enabled: boolean };
  security: { cronConfigured: boolean; vapidConfigured: boolean; adminPasswordEnabled: boolean };
}

export default function AdminSistemPage() {
  const [diag, setDiag] = useState<IntegrationsData | null>(null);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = { authorization: `Bearer ${getNextAdminToken()}` };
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
        { label: 'Midtrans', value: diag.midtrans.enabled ? (diag.midtrans.production ? 'PRODUCTION' : 'SANDBOX') : 'MANUAL', hint: diag.midtrans.enabled ? 'Aktif' : 'Transfer manual', ok: diag.midtrans.enabled },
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
