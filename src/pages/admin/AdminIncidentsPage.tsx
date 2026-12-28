import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { getAdminToken } from '../../lib/api';
import { tanggalJam } from '../../lib/format';
import { Select } from '../../components/ui/Input';

interface IncidentRow {
  id: string;
  title: string;
  module: string;
  severity: string;
  status: string;
  correlation_id: string;
  summary: string;
  updated_at: string;
}

export function AdminIncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [moduleName, setModuleName] = useState('orders');
  const [severity, setSeverity] = useState('P2');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops/incidents', { headers: { authorization: `Bearer ${getAdminToken()}` } });
      const json = (await res.json().catch(() => ({}))) as { incidents?: IncidentRow[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat insiden (${res.status}).`);
      setIncidents(json.incidents ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat insiden.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const reportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await fetch('/api/admin/ops/issues', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getAdminToken()}` },
      body: JSON.stringify({ category: 'bug', module: moduleName, severity, description }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; incident?: IncidentRow };
    if (!res.ok) setError(json.error || 'Gagal melapor.');
    else {
      setNotice(`Tercatat: ${json.incident?.correlation_id ?? ''}`);
      setDescription('');
      await load();
    }
  };

  return (
    <AdminShell active="incidents" title="Insiden & Masalah">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Activity className="size-5 text-[var(--accent)]" aria-hidden="true" />
              System Health &amp; Insiden
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Laporan masalah tersanitasi (masking HP &amp; redaksi token).</p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>
        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}
        <form onSubmit={reportIssue} className="grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 sm:grid-cols-3">
          <input value={moduleName} onChange={(e) => setModuleName(e.target.value)} placeholder="Modul" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
          <Select aria-label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="P0">P0 — Critical</option>
            <option value="P1">P1 — High</option>
            <option value="P2">P2 — Medium</option>
            <option value="P3">P3 — Low</option>
          </Select>
          <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]">Kirim Laporan</button>
          <textarea required minLength={5} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Gejala masalah (tanpa password/token)." className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-xs sm:col-span-3" />
        </form>
        <div className="space-y-2">
          {incidents.length === 0 ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 text-center text-xs text-[var(--text-muted)]">Belum ada insiden terbuka.</div>
          ) : incidents.map((inc) => (
            <div key={inc.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
              <p><strong className="font-mono text-[var(--accent)]">[{inc.severity}]</strong> {inc.title} <span className="font-mono text-[10px] text-[var(--text-muted)]">· {inc.status} · {tanggalJam(inc.updated_at)}</span></p>
              <p className="mt-1 text-[var(--text-secondary)]">{inc.summary}</p>
            </div>
          ))}
        </div>
      </div>
    </AdminShell>
  );
}
