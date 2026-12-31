'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { tanggalJam } from '../../../src/lib/format';
import type {
  IncidentSeverity,
  IncidentStatus,
  SystemIncidentRecord,
} from '../../../server/lib/ops-store';

function severityClass(severity: IncidentSeverity): string {
  if (severity === 'P0' || severity === 'P1') return 'text-[var(--v2-danger-fg)]';
  if (severity === 'P2') return 'text-[var(--v2-warning-fg)]';
  return 'text-[var(--v2-text-muted)]';
}

export default function AdminInsidenPage() {
  const [incidents, setIncidents] = useState<SystemIncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');

  const [category, setCategory] = useState('bug');
  const [moduleName, setModuleName] = useState('orders');
  const [severity, setSeverity] = useState<IncidentSeverity>('P2');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/ops/incidents', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        incidents?: SystemIncidentRecord[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal memuat insiden (${res.status}).`);
      setIncidents(Array.isArray(json.incidents) ? json.incidents : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar insiden.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/ops/incidents', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ category, module: moduleName, severity, description }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk melapor insiden.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        incident?: SystemIncidentRecord;
      };
      if (!res.ok) throw new Error(json.error || 'Gagal melaporkan masalah.');
      setNotice(`Laporan dicatat dengan kode korelasi ${json.incident?.correlation_id ?? ''}.`);
      setDescription('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melaporkan masalah.');
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (id: string, status: IncidentStatus) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch('/api/admin/ops/incidents', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ id, status, note: `Transisi ke ${status}` }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memperbarui status.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || 'Gagal memperbarui status insiden.');
      }
      setNotice(`Status insiden diperbarui ke ${status}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status insiden.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <NextAdminShell title="Insiden & Masalah">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
              <Activity className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              System Health &amp; Insiden
            </h1>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Pencatatan masalah internal yang disanitasi (tanpa password, token, atau nomor HP mentah).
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

        <section className="oc-card space-y-3 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            Laporkan Masalah (Staf)
          </h2>
          <form onSubmit={handleReport} className="grid gap-2.5 sm:grid-cols-3">
            <Select
              aria-label="Kategori"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="bug">Bug Aplikasi</option>
              <option value="payment">Pembayaran</option>
              <option value="notification">Notifikasi / WA</option>
              <option value="machine">Mesin / Produksi</option>
              <option value="storage">Upload / Drive</option>
            </Select>
            <input
              value={moduleName}
              onChange={(e) => setModuleName(e.target.value)}
              placeholder="Modul / halaman"
              className="oc-input h-10 rounded-[4px] px-3 text-xs"
            />
            <Select
              aria-label="Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
            >
              <option value="P0">P0 — Critical</option>
              <option value="P1">P1 — High</option>
              <option value="P2">P2 — Medium</option>
              <option value="P3">P3 — Low</option>
            </Select>
            <textarea
              required
              minLength={5}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan gejala masalah (jangan masukkan password/token)."
              className="oc-input rounded-[4px] p-3 text-xs sm:col-span-3"
            />
            <button
              type="submit"
              disabled={busy}
              className="oc-btn oc-btn-contrast min-h-10 justify-center rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50 sm:col-span-3"
            >
              Kirim Laporan
            </button>
          </form>
        </section>

        <section className="space-y-3">
          {loading ? (
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-xs text-[var(--v2-text-muted)]">
              Memuat daftar insiden…
            </div>
          ) : incidents.length === 0 ? (
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-xs text-[var(--v2-text-faint)]">
              Belum ada insiden terbuka.
            </div>
          ) : (
            incidents.map((inc) => (
              <article key={inc.id} className="oc-card space-y-2 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className={`font-mono font-semibold ${severityClass(inc.severity)}`}>
                      [{inc.severity}]
                    </span>{' '}
                    <span className="font-semibold text-[var(--v2-text-base)]">{inc.title}</span>
                    <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                      {inc.correlation_id} · {inc.module} · {tanggalJam(inc.updated_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">
                      {inc.status}
                    </span>
                    {inc.status !== 'resolved' && inc.status !== 'closed' && (
                      <button
                        type="button"
                        disabled={busyId === inc.id}
                        onClick={() => void updateStatus(inc.id, 'resolved')}
                        className="oc-btn oc-btn-neutral min-h-8 rounded-[4px] px-2.5 text-[11px] disabled:opacity-50"
                      >
                        Tandai Selesai
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[var(--v2-text-muted)]">{inc.summary}</p>
              </article>
            ))
          )}
        </section>
      </div>
    </NextAdminShell>
  );
}
