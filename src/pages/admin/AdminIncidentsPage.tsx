import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminFetch } from '../../lib/api';
import { useApp } from '../../lib/router';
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

const STATUS_LABEL: Record<string, string> = {
  detected: 'Terdeteksi',
  acknowledged: 'Diterima',
  assigned: 'Ditugaskan',
  investigating: 'Diinvestigasi',
  mitigated: 'Dimitigasi',
  resolved: 'Selesai',
  closed: 'Ditutup',
};

export function AdminIncidentsPage() {
  const { navigate } = useApp();
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [moduleName, setModuleName] = useState('orders');
  const [severity, setSeverity] = useState('P2');
  const [description, setDescription] = useState('');
  const [statusNotes, setStatusNotes] = useState<Record<string, string>>({});

  const updateIncident = async (id: string, status: string) => {
    setError('');
    setNotice('');
    const res = await adminFetch(`/api/admin/ops/incidents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status, mitigation: statusNotes[id] ?? '', note: statusNotes[id] ?? '' }),
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) setError(json.error || `Gagal memperbarui status (${res.status}).`);
    else {
      setNotice(`Status insiden diperbarui ke ${status}.`);
      setStatusNotes((prev) => ({ ...prev, [id]: '' }));
      await load();
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/ops/incidents', undefined, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as { incidents?: IncidentRow[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat insiden (${res.status}).`);
      setIncidents(json.incidents ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat insiden.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const reportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await adminFetch('/api/admin/ops/issues', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category: 'bug', module: moduleName, severity, description }),
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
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
              <Activity className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Kesehatan Sistem &amp; Insiden
            </h2>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Data pribadi dan kredensial otomatis disamarkan sebelum disimpan.</p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>
        {notice && <p role="status" className="rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] p-3 text-xs text-[var(--v2-success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3 text-xs text-[var(--v2-danger-fg)]">{error}</p>}
        <form onSubmit={reportIssue} className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-3">
          <input value={moduleName} onChange={(e) => setModuleName(e.target.value)} placeholder="Modul" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)]" />
          <Select aria-label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="P0">P0 — Critical</option>
            <option value="P1">P1 — High</option>
            <option value="P2">P2 — Medium</option>
            <option value="P3">P3 — Low</option>
          </Select>
          <button type="submit" className="oc-btn-contrast min-h-11 cursor-pointer rounded-[4px] px-4 text-xs font-semibold">Kirim Laporan</button>
          <textarea required minLength={5} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Gejala masalah (tanpa password/token)." className="rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-xs text-[var(--v2-text-base)] sm:col-span-3" />
        </form>
        <div className="space-y-2">
          {incidents.length === 0 ? (
            <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 text-center text-xs text-[var(--v2-text-muted)]">Belum ada insiden terbuka.</div>
          ) : incidents.map((inc) => (
            <div key={inc.id} className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs">
              <p><strong className="font-mono text-[var(--v2-text-accent)]">[{inc.severity}]</strong> {inc.title} <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">· {STATUS_LABEL[inc.status] ?? inc.status} · {tanggalJam(inc.updated_at)}</span></p>
              <p className="text-[var(--v2-text-muted)]">{inc.summary}</p>
              {inc.status !== 'closed' && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--v2-border-base)] pt-2">
                  <input
                    value={statusNotes[inc.id] ?? ''}
                    onChange={(e) => setStatusNotes((prev) => ({ ...prev, [inc.id]: e.target.value }))}
                    placeholder="Catatan penanganan / akar masalah"
                    className="min-h-10 flex-1 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 text-xs text-[var(--v2-text-base)]"
                  />
                  {(['acknowledged', 'investigating', 'mitigated', 'resolved', 'closed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={inc.status === st}
                      onClick={() => void updateIncident(inc.id, st)}
                      className="min-h-9 cursor-pointer rounded border border-[var(--v2-border-strong)] px-2.5 text-[11px] disabled:opacity-40"
                    >
                      {STATUS_LABEL[st]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </AdminShell>
  );
}
