'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { tanggalJam } from '../../../src/lib/format';
import type { IncidentSeverity, IncidentStatus, SystemIncidentRecord } from '../../../server/lib/ops-store';

export default function AdminInsidenPage() {
  const [incidents, setIncidents] = useState<SystemIncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [category, setCategory] = useState('bug');
  const [moduleName, setModuleName] = useState('orders');
  const [severity, setSeverity] = useState<IncidentSeverity>('P2');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops/incidents', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as { incidents?: SystemIncidentRecord[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat insiden (${res.status}).`);
      setIncidents(json.incidents ?? []);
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
    setError('');
    setNotice('');
    const res = await fetch('/api/admin/ops/incidents', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${getNextAdminToken()}`,
      },
      body: JSON.stringify({ category, module: moduleName, severity, description }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; incident?: SystemIncidentRecord };
    if (!res.ok) {
      setError(json.error || 'Gagal melaporkan masalah.');
      return;
    }
    setNotice(`Laporan dicatat dengan kode korelasi ${json.incident?.correlation_id ?? ''}.`);
    setDescription('');
    await load();
  };

  const updateStatus = async (id: string, status: IncidentStatus) => {
    const res = await fetch('/api/admin/ops/incidents', {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${getNextAdminToken()}`,
      },
      body: JSON.stringify({ id, status, note: `Transisi ke ${status}` }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(json.error || 'Gagal memperbarui status insiden.');
      return;
    }
    await load();
  };

  return (
    <NextAdminShell title="Insiden & Masalah">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Activity className="size-5 text-[var(--accent)]" aria-hidden="true" />
              System Health &amp; Insiden
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Pencatatan masalah internal yang disanitasi (tanpa password, token, atau nomor HP mentah).
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 text-xs font-medium">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}

        <section className="card space-y-3 p-5">
          <h2 className="text-base font-semibold">Laporkan Masalah (Staf)</h2>
          <form onSubmit={handleReport} className="grid gap-2 sm:grid-cols-3">
            <Select aria-label="Kategori" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="bug">Bug Aplikasi</option>
              <option value="payment">Pembayaran</option>
              <option value="notification">Notifikasi / WA</option>
              <option value="machine">Mesin / Produksi</option>
              <option value="storage">Upload / Drive</option>
            </Select>
            <input value={moduleName} onChange={(e) => setModuleName(e.target.value)} placeholder="Modul / halaman" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <Select aria-label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}>
              <option value="P0">P0 — Critical</option>
              <option value="P1">P1 — High</option>
              <option value="P2">P2 — Medium</option>
              <option value="P3">P3 — Low</option>
            </Select>
            <textarea required minLength={5} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Jelaskan gejala masalah (jangan masukkan password/token)." className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 text-xs sm:col-span-3" />
            <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] sm:col-span-3">
              Kirim Laporan
            </button>
          </form>
        </section>

        <section className="space-y-3">
          {incidents.length === 0 ? (
            <div className="card p-6 text-center text-xs text-[var(--text-muted)]">Belum ada insiden terbuka.</div>
          ) : (
            incidents.map((inc) => (
              <article key={inc.id} className="card space-y-2 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-[var(--accent)]">[{inc.severity}]</span>{' '}
                    <span className="font-semibold">{inc.title}</span>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {inc.correlation_id} · {inc.module} · {tanggalJam(inc.updated_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-[var(--border)] px-2 py-0.5 font-mono uppercase">{inc.status}</span>
                    {inc.status !== 'resolved' && inc.status !== 'closed' && (
                      <button type="button" onClick={() => void updateStatus(inc.id, 'resolved')} className="min-h-9 cursor-pointer rounded-md border border-[var(--border-strong)] px-2.5 text-[11px] hover:bg-[var(--surface-hover)]">
                        Tandai Selesai
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[var(--text-secondary)]">{inc.summary}</p>
              </article>
            ))
          )}
        </section>
      </div>
    </NextAdminShell>
  );
}
