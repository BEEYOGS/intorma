import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Lock, RefreshCw, RotateCcw, Search, ShieldCheck } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Select } from '../../components/ui/Input';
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

const RISK_LABEL: Record<string, string> = {
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
  critical: 'Kritis',
};

const VERSION_STATUS_LABEL: Record<string, string> = {
  draft: 'Draf',
  pending_approval: 'Menunggu persetujuan',
  published: 'Aktif',
  superseded: 'Digantikan',
  rolled_back: 'Dipulihkan',
};

export function AdminControlCenterPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<ConfigSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ConfigDomain | 'all' | 'umk' | 'audit' | 'unsupported'>('all');
  const [draftValues, setDraftValues] = useState<Record<string, { value: string; reason: string; source: string }>>({});

  // UMK form state
  const [umkId, setUmkId] = useState('');
  const [umkProvCode, setUmkProvCode] = useState('61');
  const [umkProvName, setUmkProvName] = useState('Kalimantan Barat');
  const [umkRegCode, setUmkRegCode] = useState('6172');
  const [umkRegName, setUmkRegName] = useState('Kota Singkawang');
  const [umkType, setUmkType] = useState<'UMP' | 'UMK' | 'UMSP' | 'UMSK'>('UMK');
  const [umkAmount, setUmkAmount] = useState('3563682');
  const [umkValidFrom, setUmkValidFrom] = useState('2027-01-01');
  const [umkStatus, setUmkStatus] = useState<'draft' | 'verified' | 'superseded'>('draft');
  const [umkDecree, setUmkDecree] = useState('');
  const [umkSourceUrl, setUmkSourceUrl] = useState('');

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
      setError(err instanceof Error ? err.message : 'Gagal memuat Pusat Kebijakan.');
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
      if (tab !== 'all' && tab !== 'umk' && tab !== 'audit' && tab !== 'unsupported' && d.domain !== tab) return false;
      if (!q) return true;
      return `${d.key} ${d.label} ${d.description}`.toLowerCase().includes(q);
    });
  }, [data, tab, query]);

  const exportConfig = async () => {
    setError('');
    setNotice('');
    const res = await adminFetch('/api/admin/config/export', undefined, () => navigate('/admin/login'));
    if (res.status === 401) return;
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error || `Gagal mengekspor pengaturan (${res.status}).`);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'intorma-config-non-secret.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setNotice('Pengaturan berhasil diekspor (tanpa rahasia/kredensial).');
  };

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
    const res = await adminFetch(
      '/api/admin/config/draft',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: def.key, value: parsedVal, reason: f.reason, sourceDocument: f.source }),
      },
      () => navigate('/admin/login'),
    );
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string; draft?: ConfigVersionRecord };
    if (!res.ok) {
      setError(json.error || 'Gagal menyimpan draf.');
      return;
    }
    setNotice(`Draf v${json.draft?.version_number ?? ''} ${def.label} disimpan.`);
    await load();
  };

  const publish = async (id: string) => {
    setError('');
    const res = await adminFetch(`/api/admin/config/${encodeURIComponent(id)}/publish`, { method: 'POST' }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal mempublikasikan.');
      return;
    }
    setNotice('Kebijakan dipublikasikan dan langsung aktif.');
    await load();
  };

  const rollback = async (id: string) => {
    setError('');
    const res = await adminFetch(
      `/api/admin/config/${encodeURIComponent(id)}/rollback`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: 'Pemulihan manual dari Pusat Kebijakan' }),
      },
      () => navigate('/admin/login'),
    );
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal memulihkan versi.');
      return;
    }
    setNotice('Versi sebelumnya dipulihkan sebagai versi baru.');
    await load();
  };

  const saveUmk = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await adminFetch(
      '/api/admin/config/wage-rules',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: umkId,
          country_code: 'ID',
          province_code: umkProvCode,
          province_name: umkProvName,
          regency_code: umkRegCode,
          regency_name: umkRegName,
          minimum_type: umkType,
          amount: Math.max(0, Number.parseInt(umkAmount, 10) || 0),
          valid_from: umkValidFrom,
          verification_status: umkStatus,
          decree_number: umkDecree,
          source_document_url: umkSourceUrl,
        }),
      },
      () => navigate('/admin/login'),
    );
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal menyimpan aturan UMK.');
      return;
    }
    setNotice(`Aturan ${umkType} ${umkRegName} disimpan (${umkStatus === 'verified' ? 'Terverifikasi SK' : 'Draf'}).`);
    setUmkId('');
    await load();
  };

  const loadUmkIntoForm = (r: WageMinimumRule) => {
    setUmkId(r.id);
    setUmkProvCode(r.province_code);
    setUmkProvName(r.province_name);
    setUmkRegCode(r.regency_code);
    setUmkRegName(r.regency_name);
    setUmkType(r.minimum_type);
    setUmkAmount(String(r.amount));
    setUmkValidFrom(r.valid_from);
    setUmkStatus(r.verification_status);
    setUmkDecree(r.decree_number ?? '');
    setUmkSourceUrl(r.source_document_url ?? '');
  };

  return (
    <AdminShell active="control-center" title="Pusat Kebijakan & UMK">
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
            <button
              type="button"
              onClick={() => void exportConfig()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Ekspor Pengaturan
            </button>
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
          {(['all', 'company', 'billing', 'order', 'design', 'production', 'payroll', 'security', 'umk', 'audit', 'unsupported'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs ${tab === k ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}
            >
              {k === 'all' ? 'Semua' : k === 'umk' ? 'UMK' : k === 'audit' ? 'Riwayat Audit' : k === 'unsupported' ? 'Belum Tersedia' : CONFIG_DOMAIN_LABELS[k].split(',')[0]}
            </button>
          ))}
        </div>

        {tab === 'umk' ? (
          <div className="space-y-4">
            <form onSubmit={saveUmk} className="grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 sm:grid-cols-2 lg:grid-cols-4">
              <h3 className="text-sm font-semibold sm:col-span-2 lg:col-span-4">
                {umkId ? 'Perbarui / Verifikasi SK Aturan UMK' : 'Tambah Aturan UMK / UMP Daerah'}
              </h3>
              <input required value={umkProvCode} onChange={(e) => setUmkProvCode(e.target.value)} placeholder="Kode provinsi (61)" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-mono" />
              <input required value={umkProvName} onChange={(e) => setUmkProvName(e.target.value)} placeholder="Nama provinsi" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
              <input required value={umkRegCode} onChange={(e) => setUmkRegCode(e.target.value)} placeholder="Kode kota/kab (6172)" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-mono" />
              <input required value={umkRegName} onChange={(e) => setUmkRegName(e.target.value)} placeholder="Nama kota/kab" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
              <Select aria-label="Jenis upah minimum" value={umkType} onChange={(e) => setUmkType(e.target.value as typeof umkType)}>
                <option value="UMK">UMK (Kabupaten/Kota)</option>
                <option value="UMP">UMP (Provinsi)</option>
                <option value="UMSP">UMSP (Sektoral Provinsi)</option>
                <option value="UMSK">UMSK (Sektoral Kab/Kota)</option>
              </Select>
              <input required type="number" min={0} value={umkAmount} onChange={(e) => setUmkAmount(e.target.value)} placeholder="Nominal (Rp)" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-mono" />
              <input required type="date" value={umkValidFrom} onChange={(e) => setUmkValidFrom(e.target.value)} aria-label="Berlaku mulai" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
              <Select aria-label="Status verifikasi SK" value={umkStatus} onChange={(e) => setUmkStatus(e.target.value as typeof umkStatus)}>
                <option value="draft">Draf (perlu verifikasi SK)</option>
                <option value="verified">Terverifikasi SK resmi</option>
                <option value="superseded">Digantikan</option>
              </Select>
              <input value={umkDecree} onChange={(e) => setUmkDecree(e.target.value)} placeholder="Nomor SK Gubernur (wajib bila terverifikasi)" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:col-span-2" />
              <input value={umkSourceUrl} onChange={(e) => setUmkSourceUrl(e.target.value)} placeholder="URL dokumen sumber resmi (wajib bila terverifikasi)" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:col-span-2" />
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]">
                  {umkId ? 'Simpan Perubahan UMK' : 'Simpan Aturan UMK'}
                </button>
                {umkId && (
                  <button type="button" onClick={() => setUmkId('')} className="min-h-11 cursor-pointer rounded-md border border-[var(--border)] px-3 text-xs">
                    Batal Edit
                  </button>
                )}
              </div>
            </form>
            <div className="grid gap-3 md:grid-cols-2">
              {(data?.wageRules ?? []).map((r) => (
                <div key={r.id} className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">{r.regency_name} ({r.minimum_type})</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-[var(--accent)]">{rupiah(r.amount)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadUmkIntoForm(r)}
                      className="min-h-9 cursor-pointer rounded-md border border-[var(--border-strong)] px-2.5 text-[11px]"
                    >
                      Muat ke Form
                    </button>
                  </div>
                  <p className="font-mono text-[10px] text-[var(--warning-fg)]">
                    {r.verification_status === 'verified' ? 'Terverifikasi SK' : 'Perlu verifikasi SK'} · berlaku {r.valid_from}
                  </p>
                  {r.decree_number && <p className="text-[11px] text-[var(--text-muted)]">SK: {r.decree_number}</p>}
                </div>
              ))}
            </div>
          </div>
        ) : tab === 'audit' ? (
          <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
            <h3 className="font-semibold">Riwayat Perubahan Kebijakan</h3>
            {(data?.auditLogs ?? []).length === 0 ? (
              <p className="text-[var(--text-muted)]">Belum ada riwayat perubahan tercatat.</p>
            ) : (
              (data?.auditLogs ?? []).slice(0, 60).map((log) => (
                <div key={log.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--border)] pt-2">
                  <span>
                    <strong className="font-mono">{log.action}</strong> · {log.config_key}
                    {log.reason ? ` — ${log.reason}` : ''}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {log.actor} · {tanggalJam(log.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : tab === 'unsupported' ? (
          <div className="grid gap-3 md:grid-cols-2">
            {(data?.unsupportedCapabilities ?? []).map((cap) => (
              <div key={cap.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
                <p className="font-mono text-[10px] uppercase text-[var(--warning-fg)]">Belum tersedia — membutuhkan pengembangan</p>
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
                      <p className="text-sm font-semibold">
                        {def.label}{' '}
                        <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                          [{def.lockedGuardrail ? 'Dikunci' : RISK_LABEL[def.riskLevel] ?? def.riskLevel}]
                        </span>
                      </p>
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
                      <input placeholder="Alasan perubahan" value={f.reason} onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, reason: e.target.value } }))} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
                      {def.riskLevel === 'critical' && (
                        <input placeholder="No./URL dokumen" value={f.source} onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, source: e.target.value } }))} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
                      )}
                      <button type="button" onClick={() => void saveDraft(def)} className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]">
                        Simpan Draf
                      </button>
                    </div>
                  )}
                  {versions.slice(0, 3).map((ver) => (
                    <div key={ver.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-xs">
                      <span className="font-mono">
                        v{ver.version_number} = {String(ver.value_json)} [{VERSION_STATUS_LABEL[ver.status] ?? ver.status}] · {tanggalJam(ver.effective_from)}
                      </span>
                      {ver.status === 'draft' && (
                        <button type="button" onClick={() => void publish(ver.id)} className="min-h-9 cursor-pointer rounded-md bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-[var(--on-accent)]">
                          Publikasikan
                        </button>
                      )}
                      {ver.status === 'published' && !def.lockedGuardrail && (
                        <button type="button" onClick={() => void rollback(ver.id)} className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-md border border-[var(--border-strong)] px-2.5 text-[11px]">
                          <RotateCcw className="size-3" aria-hidden="true" /> Pulihkan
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
