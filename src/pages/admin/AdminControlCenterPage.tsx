import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Lock, RefreshCw, RotateCcw, Search, ShieldCheck } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminFetch } from '../../lib/api';
import { useApp } from '../../lib/router';
import { rupiah, tanggalJam } from '../../lib/format';
import {
  CONFIG_DOMAIN_LABELS,
  type ConfigAuditLogRecord,
  type ConfigDefinition,
  type ConfigDomain,
  type ConfigResolutionResult,
  type ConfigVersionRecord,
  type UnsupportedCapability,
} from '../../lib/config-registry';
import type { WageMinimumRule } from '../../lib/payroll-engine';

interface ConfigSnapshot {
  cacheEpoch: number;
  definitions: ConfigDefinition[];
  effective: Record<string, ConfigResolutionResult>;
  versions: ConfigVersionRecord[];
  auditLogs: ConfigAuditLogRecord[];
  wageRules: WageMinimumRule[];
  unsupportedCapabilities: UnsupportedCapability[];
}

export function AdminControlCenterPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<ConfigSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ConfigDomain | 'all' | 'umk' | 'unsupported'>('all');
  const [draftValues, setDraftValues] = useState<Record<string, { value: string; reason: string; source: string }>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/config', undefined, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as ConfigSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || `Akses ditolak (${res.status}).`);
      setData(json);
      setDraftValues((prev) => {
        const next = { ...prev };
        for (const def of json.definitions) {
          if (!next[def.key]) {
            const eff = json.effective[def.key]?.value ?? def.defaultValue;
            next[def.key] = { value: String(eff ?? ''), reason: '', source: '' };
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat Control Center.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.definitions.filter((d) => {
      if (tab !== 'all' && tab !== 'umk' && tab !== 'unsupported' && d.domain !== tab) return false;
      if (!q) return true;
      return `${d.key} ${d.label} ${d.description}`.toLowerCase().includes(q);
    });
  }, [data, tab, query]);

  const saveDraft = async (def: ConfigDefinition) => {
    const f = draftValues[def.key];
    if (!f) return;
    setError('');
    setNotice('');
    const parsedVal =
      def.valueType === 'boolean'
        ? f.value === 'true'
        : def.valueType === 'integer'
          ? Number.parseInt(f.value, 10)
          : def.valueType === 'decimal'
            ? Number.parseFloat(f.value)
            : f.value;
    const res = await adminFetch('/api/admin/config/draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: def.key, value: parsedVal, reason: f.reason, sourceDocument: f.source }),
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string; draft?: ConfigVersionRecord };
    if (!res.ok) {
      setError(json.error || 'Gagal menyimpan draft.');
      return;
    }
    setNotice(`Draft v${json.draft?.version_number ?? ''} ${def.label} disimpan.`);
    await load();
  };

  const publish = async (id: string) => {
    setError('');
    const res = await adminFetch(`/api/admin/config/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal publish.');
      return;
    }
    setNotice('Konfigurasi dipublikasikan.');
    await load();
  };

  const rollback = async (id: string) => {
    setError('');
    const res = await adminFetch(`/api/admin/config/${encodeURIComponent(id)}/rollback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: 'Rollback manual dari Pusat Kebijakan' }),
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal rollback.');
      return;
    }
    setNotice('Rollback berhasil sebagai versi baru.');
    await load();
  };

  return (
    <AdminShell active="control-center" title="Owner Control Center">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
              <ShieldCheck className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Pusat Kebijakan &amp; UMK
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Atur kebijakan bisnis berversi, tanggal berlaku, riwayat pemulihan aman, dan acuan UMK daerah.
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href="/api/admin/config/export"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Ekspor Pengaturan
            </a>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Muat Ulang
            </button>
          </div>
        </div>

        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kebijakan…"
              className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-xs"
            />
          </div>
          {(['all', 'company', 'billing', 'order', 'design', 'production', 'payroll', 'security', 'umk', 'unsupported'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs ${tab === k ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}
            >
              {k === 'all' ? 'Semua' : k === 'umk' ? 'UMK' : k === 'unsupported' ? 'Belum Tersedia' : CONFIG_DOMAIN_LABELS[k].split(',')[0]}
            </button>
          ))}
        </div>

        {tab === 'umk' ? (
          <div className="grid gap-3 md:grid-cols-2">
            {(data?.wageRules ?? []).map((r) => (
              <div key={r.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
                <p className="font-semibold text-[var(--text-primary)]">{r.regency_name} ({r.minimum_type})</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[var(--accent)]">{rupiah(r.amount)}</p>
                <p className="mt-1 font-mono text-[10px] text-[var(--warning-fg)]">
                  {r.verification_status === 'verified' ? 'VERIFIED' : 'NEEDS_VERIFICATION'} · berlaku {r.valid_from}
                </p>
              </div>
            ))}
          </div>
        ) : tab === 'unsupported' ? (
          <div className="grid gap-3 md:grid-cols-2">
            {(data?.unsupportedCapabilities ?? []).map((cap) => (
              <div key={cap.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
                <p className="font-mono text-[10px] uppercase text-[var(--warning-fg)]">Belum didukung — perlu pengembangan</p>
                <p className="mt-1 font-semibold">{cap.title}</p>
                <p className="mt-1 text-[var(--text-secondary)]">{cap.reason}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((def) => {
              const eff = data?.effective[def.key];
              const f = draftValues[def.key] ?? { value: String(def.defaultValue ?? ''), reason: '', source: '' };
              const versions = (data?.versions ?? []).filter((v) => v.config_key === def.key);
              return (
                <div key={def.key} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{def.label} <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">[{def.lockedGuardrail ? 'LOCKED' : def.riskLevel}]</span></p>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">{def.key}</p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{def.description}</p>
                    </div>
                    <p className="font-mono text-sm font-semibold text-[var(--accent)]">
                      {String(eff?.value ?? def.defaultValue)}{def.unit ? ` ${def.unit}` : ''}
                    </p>
                  </div>
                  {def.lockedGuardrail ? (
                    <p className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <Lock className="size-3.5" aria-hidden="true" /> Aturan keamanan wajib — dikunci sistem.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <input value={f.value} onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, value: e.target.value } }))} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
                      <input placeholder="Alasan" value={f.reason} onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, reason: e.target.value } }))} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
                      {def.riskLevel === 'critical' && (
                        <input placeholder="No./URL dokumen" value={f.source} onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, source: e.target.value } }))} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
                      )}
                      <button type="button" onClick={() => void saveDraft(def)} className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]">
                        Simpan Draft
                      </button>
                    </div>
                  )}
                  {versions.slice(0, 3).map((ver) => (
                    <div key={ver.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-xs">
                      <span className="font-mono">v{ver.version_number} = {String(ver.value_json)} [{ver.status}] · {tanggalJam(ver.effective_from)}</span>
                      {ver.status === 'draft' && (
                        <button type="button" onClick={() => void publish(ver.id)} className="min-h-9 cursor-pointer rounded-md bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-[var(--on-accent)]">Publikasikan</button>
                      )}
                      {ver.status === 'published' && !def.lockedGuardrail && (
                        <button type="button" onClick={() => void rollback(ver.id)} className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-md border border-[var(--border-strong)] px-2.5 text-[11px]">
                          <RotateCcw className="size-3" aria-hidden="true" /> Rollback
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
