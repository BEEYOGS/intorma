'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Download,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
} from '../../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../../_components/NextAdminShell';
import { Select } from '../../../../src/components/ui/Input';
import { DateTimePicker } from '../../../../src/components/ui/DatePicker';
import {
  CONFIG_DOMAIN_LABELS,
  type ConfigAuditLogRecord,
  type ConfigDefinition,
  type ConfigDomain,
  type ConfigResolutionResult,
  type ConfigVersionRecord,
  type UnsupportedCapability,
} from '../../../../src/lib/config-registry';
import type { WageMinimumRule } from '../../../../src/lib/payroll-engine';
import { rupiah, tanggalJam } from '../../../../src/lib/format';

interface ConfigSnapshotResponse {
  cacheEpoch: number;
  definitions: ConfigDefinition[];
  effective: Record<string, ConfigResolutionResult>;
  versions: ConfigVersionRecord[];
  auditLogs: ConfigAuditLogRecord[];
  wageRules: WageMinimumRule[];
  unsupportedCapabilities: UnsupportedCapability[];
}

interface DraftFormState {
  value: string;
  reason: string;
  sourceDocument: string;
  effectiveFrom: string;
}

function riskTone(risk: ConfigDefinition['riskLevel'], locked: boolean): string {
  if (locked) {
    return 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]';
  }
  if (risk === 'critical') {
    return 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]';
  }
  if (risk === 'high') {
    return 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]';
  }
  if (risk === 'medium') {
    return 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]';
  }
  return 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]';
}

export default function OwnerControlCenterPage() {
  const [data, setData] = useState<ConfigSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<
    ConfigDomain | 'all' | 'umk' | 'audit' | 'unsupported'
  >('all');
  const [forms, setForms] = useState<Record<string, DraftFormState>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [lastImpact, setLastImpact] = useState<{
    key: string;
    summary: string;
    examples: Array<{ label: string; before: string; after: string }>;
  } | null>(null);
  const [rollbackReasons, setRollbackReasons] = useState<Record<string, string>>({});
  const [wageDrafts, setWageDrafts] = useState<
    Record<string, { decree: string; sourceUrl: string }>
  >({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/config', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Akses Pusat Kebijakan membutuhkan sesi OWNER aktif.');
      }
      const json = (await res.json().catch(() => ({}))) as Partial<ConfigSnapshotResponse> & {
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Akses ditolak (${res.status}).`);
      const definitions = Array.isArray(json.definitions) ? json.definitions : [];
      const effective = json.effective ?? {};
      setData({
        cacheEpoch: json.cacheEpoch ?? 0,
        definitions,
        effective,
        versions: Array.isArray(json.versions) ? json.versions : [],
        auditLogs: Array.isArray(json.auditLogs) ? json.auditLogs : [],
        wageRules: Array.isArray(json.wageRules) ? json.wageRules : [],
        unsupportedCapabilities: Array.isArray(json.unsupportedCapabilities)
          ? json.unsupportedCapabilities
          : [],
      });
      setForms((prev) => {
        const next = { ...prev };
        for (const def of definitions) {
          if (!next[def.key]) {
            const eff = effective[def.key]?.value ?? def.defaultValue;
            next[def.key] = {
              value: Array.isArray(eff) ? eff.join(', ') : String(eff ?? ''),
              reason: '',
              sourceDocument: '',
              effectiveFrom: '',
            };
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat Pusat Kebijakan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const domains = useMemo(() => {
    if (!data) return [] as ConfigDomain[];
    return Array.from(new Set(data.definitions.map((d) => d.domain)));
  }, [data]);

  const filteredDefs = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.definitions.filter((d) => {
      if (
        activeTab !== 'all' &&
        activeTab !== 'umk' &&
        activeTab !== 'audit' &&
        activeTab !== 'unsupported'
      ) {
        if (d.domain !== activeTab) return false;
      }
      if (!q) return true;
      return `${d.key} ${d.label} ${d.description} ${d.domain}`.toLowerCase().includes(q);
    });
  }, [data, activeTab, query]);

  const parseTypedValue = (def: ConfigDefinition, raw: string): unknown => {
    if (def.valueType === 'boolean') return raw === 'true';
    if (def.valueType === 'integer') return Number.parseInt(raw, 10);
    if (def.valueType === 'decimal') return Number.parseFloat(raw);
    if (def.valueType === 'string_list') {
      return raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return raw;
  };

  const handleCreateDraft = async (def: ConfigDefinition) => {
    const form = forms[def.key];
    if (!form) return;
    setBusyKey(def.key);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/config/draft', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({
          key: def.key,
          value: parseTypedValue(def, form.value),
          reason: form.reason,
          sourceDocument: form.sourceDocument,
          effectiveFrom: form.effectiveFrom ? new Date(form.effectiveFrom).toISOString() : undefined,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk menyimpan draft.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        draft?: ConfigVersionRecord;
        impact?: {
          summary: string;
          examples: Array<{ label: string; before: string; after: string }>;
        };
      };
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan draft.');
      setNotice(`Draft v${json.draft?.version_number ?? ''} untuk ${def.label} tersimpan.`);
      if (json.impact) setLastImpact({ key: def.key, ...json.impact });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat draft.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePublish = async (versionId: string, label: string) => {
    setBusyKey(versionId);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/config/${encodeURIComponent(versionId)}/publish`, {
        method: 'POST',
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk mempublikasikan konfigurasi.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        cacheEpoch?: number;
      };
      if (!res.ok) throw new Error(json.error || 'Gagal mempublikasikan versi.');
      setNotice(`${label} berhasil dipublikasikan (cache epoch ${json.cacheEpoch ?? '-'}).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal publish konfigurasi.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRollback = async (versionId: string, label: string) => {
    const reason = (rollbackReasons[versionId] ?? '').trim();
    if (reason.length < 5) {
      setError('Isi alasan rollback minimal 5 karakter.');
      return;
    }
    setBusyKey(versionId);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/config/${encodeURIComponent(versionId)}/rollback`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ reason }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk rollback.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        restored?: ConfigVersionRecord;
      };
      if (!res.ok) throw new Error(json.error || 'Gagal melakukan rollback.');
      setNotice(
        `Rollback ${label} selesai sebagai versi baru v${json.restored?.version_number ?? ''}.`,
      );
      setRollbackReasons((prev) => ({ ...prev, [versionId]: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal rollback.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyWage = async (rule: WageMinimumRule) => {
    const draft = wageDrafts[rule.id] ?? {
      decree: rule.decree_number,
      sourceUrl: rule.source_document_url,
    };
    setBusyKey(rule.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/config/wage-rules', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({
          ...rule,
          decree_number: draft.decree,
          source_document_url: draft.sourceUrl,
          verification_status: 'verified',
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk memverifikasi UMK.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal memverifikasi aturan UMK.');
      setNotice(`${rule.regency_name} (${rule.minimum_type}) diverifikasi dengan nomor SK resmi.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan aturan UMK.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportConfig = async () => {
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/config/export', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk mengekspor pengaturan.');
      }
      if (!res.ok) throw new Error('Gagal mengekspor pengaturan.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `intorma-config-non-secret-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Pengaturan berhasil diekspor (tanpa rahasia/kredensial).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor pengaturan.');
    }
  };

  return (
    <NextAdminShell title="Pusat Kebijakan & UMK">
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link
              href="/admin/pengaturan"
              className="inline-flex min-h-8 items-center gap-1.5 text-xs text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Kembali ke Pengaturan
            </Link>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
              <ShieldCheck className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Pusat Kebijakan &amp; UMK
            </h1>
            <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
              Atur kebijakan bisnis berversi tanpa mengubah kode. Aturan keamanan &amp; hukum wajib tetap dikunci sistem.
              {data ? ` · Versi cache: ${data.cacheEpoch}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportConfig()}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Ekspor Pengaturan
            </button>
            <button
              type="button"
              onClick={() => void load()}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
            >
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Muat Ulang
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

        {lastImpact && (
          <section className="oc-card space-y-2 border-[var(--v2-info-border)] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--v2-text-accent)]">
              Simulasi Dampak (Read-only) — {lastImpact.key}
            </p>
            <p className="text-xs text-[var(--v2-text-muted)]">{lastImpact.summary}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {lastImpact.examples.map((ex) => (
                <div
                  key={ex.label}
                  className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-2.5 text-xs"
                >
                  <p className="font-medium text-[var(--v2-text-base)]">{ex.label}</p>
                  <p className="mt-1 font-mono text-[var(--v2-text-faint)]">
                    Sebelum: {ex.before}
                  </p>
                  <p className="font-mono text-[var(--v2-text-base)]">Sesudah: {ex.after}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-faint)]"
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari key / kebijakan…"
              aria-label="Cari konfigurasi"
              className="oc-input h-9 w-full rounded-[4px] pl-9 pr-3 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Semua'],
                ...domains.map((d) => [d, CONFIG_DOMAIN_LABELS[d].split(',')[0]] as const),
                ['umk', 'UMK'],
                ['audit', 'Riwayat Audit'],
                ['unsupported', 'Belum Tersedia'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`min-h-9 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium transition-colors ${
                  activeTab === key
                    ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading && !data ? (
          <div className="oc-card p-6 text-xs text-[var(--v2-text-muted)]">
            Memuat registry konfigurasi…
          </div>
        ) : activeTab === 'umk' ? (
          <section className="space-y-3">
            <div className="oc-card p-4 text-xs text-[var(--v2-text-muted)]">
              <strong className="text-[var(--v2-text-base)]">Penting:</strong> Nilai UMK Kalimantan Barat 2027 di bawah berstatus{' '}
              <span className="font-mono text-[var(--v2-warning-fg)]">Perlu verifikasi SK</span>{' '}
              sampai dicocokkan dengan salinan SK Gubernur resmi dan dokumen sumber diisi.
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {(data?.wageRules ?? []).map((rule) => {
                const draft = wageDrafts[rule.id] ?? {
                  decree: rule.decree_number,
                  sourceUrl: rule.source_document_url,
                };
                return (
                  <article key={rule.id} className="oc-card space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--v2-text-base)]">
                          {rule.regency_name}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                          {rule.minimum_type} · {rule.regency_code} · berlaku {rule.valid_from}
                        </p>
                      </div>
                      <span
                        className={`rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          rule.verification_status === 'verified'
                            ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                            : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                        }`}
                      >
                        {rule.verification_status === 'verified'
                          ? 'Terverifikasi SK'
                          : 'Perlu verifikasi SK'}
                      </span>
                    </div>
                    <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                      {rupiah(rule.amount)}
                    </p>
                    <div className="grid gap-2">
                      <input
                        value={draft.decree}
                        onChange={(e) =>
                          setWageDrafts((prev) => ({
                            ...prev,
                            [rule.id]: { ...draft, decree: e.target.value },
                          }))
                        }
                        placeholder="Nomor SK Gubernur (wajib untuk verified)"
                        className="oc-input h-10 rounded-[4px] px-3 text-xs"
                      />
                      <input
                        value={draft.sourceUrl}
                        onChange={(e) =>
                          setWageDrafts((prev) => ({
                            ...prev,
                            [rule.id]: { ...draft, sourceUrl: e.target.value },
                          }))
                        }
                        placeholder="URL / referensi dokumen resmi"
                        className="oc-input h-10 rounded-[4px] px-3 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyKey === rule.id}
                        onClick={() => void handleVerifyWage(rule)}
                        className="oc-btn oc-btn-contrast min-h-10 justify-center rounded-[4px] px-3 text-xs font-semibold disabled:opacity-60"
                      >
                        {busyKey === rule.id ? 'Menyimpan…' : 'Simpan & Verifikasi SK'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : activeTab === 'audit' ? (
          <section className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                <tr>
                  <th className="px-3.5 py-2.5">Waktu</th>
                  <th className="px-3.5 py-2.5">Aksi</th>
                  <th className="px-3.5 py-2.5">Key</th>
                  <th className="px-3.5 py-2.5">Aktor</th>
                  <th className="px-3.5 py-2.5">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-muted)]">
                {(data?.auditLogs ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3.5 py-6 text-center text-[var(--v2-text-faint)]"
                    >
                      Belum ada riwayat perubahan konfigurasi.
                    </td>
                  </tr>
                ) : (
                  (data?.auditLogs ?? []).map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--v2-row-hover)]">
                      <td className="whitespace-nowrap px-3.5 py-2 tabular-nums text-[var(--v2-text-faint)]">
                        {tanggalJam(log.created_at)}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-[var(--v2-text-base)]">
                        {log.action}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-[var(--v2-text-muted)]">
                        {log.config_key}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-[var(--v2-text-base)]">
                        {log.actor}
                      </td>
                      <td className="px-3.5 py-2 text-[var(--v2-text-muted)]">
                        {log.reason || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        ) : activeTab === 'unsupported' ? (
          <section className="grid gap-3 md:grid-cols-2">
            {(data?.unsupportedCapabilities ?? []).map((cap) => (
              <article key={cap.id} className="oc-card space-y-2 p-4">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-warning-fg)]">
                  Belum didukung — perlu pengembangan · {cap.area}
                </p>
                <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">{cap.title}</h2>
                <p className="text-xs text-[var(--v2-text-muted)]">{cap.reason}</p>
              </article>
            ))}
          </section>
        ) : (
          <div className="space-y-4">
            {filteredDefs.map((def) => {
              const eff = data?.effective[def.key];
              const form = forms[def.key] ?? {
                value: String(def.defaultValue ?? ''),
                reason: '',
                sourceDocument: '',
                effectiveFrom: '',
              };
              const versionsForKey = (data?.versions ?? []).filter((v) => v.config_key === def.key);
              return (
                <article key={def.key} className="oc-card space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                          {def.label}
                        </h2>
                        <span
                          className={`rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] uppercase ${riskTone(def.riskLevel, def.lockedGuardrail)}`}
                        >
                          {def.lockedGuardrail ? 'LOCKED' : def.riskLevel}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[var(--v2-text-faint)]">{def.key}</p>
                      <p className="text-xs text-[var(--v2-text-muted)]">{def.description}</p>
                      <p className="text-[11px] text-[var(--v2-text-faint)]">{def.helpText}</p>
                    </div>
                    <div className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2 text-right">
                      <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                        {eff?.source === 'system_default'
                          ? 'Default Sistem'
                          : `Override (${eff?.source ?? 'company'} v${eff?.versionNumber ?? 0})`}
                      </p>
                      <p className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-accent)]">
                        {String(eff?.value ?? def.defaultValue)}
                        {def.unit ? ` ${def.unit}` : ''}
                      </p>
                    </div>
                  </div>

                  {def.lockedGuardrail ? (
                    <div className="flex items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-3 text-xs text-[var(--v2-text-muted)]">
                      <Lock className="size-4 shrink-0" aria-hidden="true" />
                      Guardrail wajib ini dijaga oleh backend dan tidak dapat dimatikan dari akun Owner.
                    </div>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      {def.valueType === 'boolean' ? (
                        <Select
                          aria-label={def.label}
                          value={form.value}
                          onChange={(e) =>
                            setForms((p) => ({
                              ...p,
                              [def.key]: { ...form, value: e.target.value },
                            }))
                          }
                        >
                          <option value="true">Aktif (true)</option>
                          <option value="false">Nonaktif (false)</option>
                        </Select>
                      ) : def.valueType === 'enum' ? (
                        <Select
                          aria-label={def.label}
                          value={form.value}
                          onChange={(e) =>
                            setForms((p) => ({
                              ...p,
                              [def.key]: { ...form, value: e.target.value },
                            }))
                          }
                        >
                          {(def.validation.enumValues ?? []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <input
                          aria-label={def.label}
                          type={
                            def.valueType === 'integer' || def.valueType === 'decimal'
                              ? 'number'
                              : 'text'
                          }
                          step={def.valueType === 'decimal' ? '0.1' : undefined}
                          value={form.value}
                          onChange={(e) =>
                            setForms((p) => ({
                              ...p,
                              [def.key]: { ...form, value: e.target.value },
                            }))
                          }
                          className="oc-input h-10 rounded-[4px] px-3 text-xs tabular-nums"
                        />
                      )}
                      <DateTimePicker
                        aria-label={`Tanggal efektif ${def.label}`}
                        value={form.effectiveFrom}
                        onChange={(val) =>
                          setForms((p) => ({
                            ...p,
                            [def.key]: { ...form, effectiveFrom: val },
                          }))
                        }
                      />
                      <input
                        aria-label={`Alasan ${def.label}`}
                        placeholder={
                          def.riskLevel === 'high' || def.riskLevel === 'critical'
                            ? 'Alasan (wajib min 5 kar.)'
                            : 'Alasan perubahan'
                        }
                        value={form.reason}
                        onChange={(e) =>
                          setForms((p) => ({
                            ...p,
                            [def.key]: { ...form, reason: e.target.value },
                          }))
                        }
                        className="oc-input h-10 rounded-[4px] px-3 text-xs"
                      />
                      <div className="flex gap-2">
                        {def.riskLevel === 'critical' && (
                          <input
                            aria-label={`Dokumen sumber ${def.label}`}
                            placeholder="No./URL dokumen sumber"
                            value={form.sourceDocument}
                            onChange={(e) =>
                              setForms((p) => ({
                                ...p,
                                [def.key]: { ...form, sourceDocument: e.target.value },
                              }))
                            }
                            className="oc-input h-10 w-full rounded-[4px] px-3 text-xs"
                          />
                        )}
                        <button
                          type="button"
                          disabled={busyKey === def.key}
                          onClick={() => void handleCreateDraft(def)}
                          className="oc-btn oc-btn-contrast min-h-10 shrink-0 rounded-[4px] px-3.5 text-xs font-semibold disabled:opacity-60"
                        >
                          {busyKey === def.key ? '…' : 'Simpan Draft'}
                        </button>
                      </div>
                    </div>
                  )}

                  {versionsForKey.length > 0 && (
                    <div className="space-y-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-3">
                      <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                        Riwayat Versi
                      </p>
                      <div className="space-y-2">
                        {versionsForKey.slice(0, 5).map((ver) => (
                          <div
                            key={ver.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2 text-xs"
                          >
                            <div className="space-y-0.5">
                              <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
                                v{ver.version_number}
                              </span>{' '}
                              <span className="font-mono text-[var(--v2-text-accent)]">
                                {String(ver.value_json)}
                              </span>{' '}
                              <span className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                                [{ver.status}]
                              </span>
                              <p className="text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                                {ver.created_by} · efektif {tanggalJam(ver.effective_from)}
                                {ver.reason ? ` · ${ver.reason}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {ver.status === 'draft' && (
                                <button
                                  type="button"
                                  disabled={busyKey === ver.id}
                                  onClick={() =>
                                    void handlePublish(
                                      ver.id,
                                      `${def.label} v${ver.version_number}`,
                                    )
                                  }
                                  className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-60"
                                >
                                  Publikasikan
                                </button>
                              )}
                              {ver.status === 'published' && !def.lockedGuardrail && (
                                <>
                                  <input
                                    placeholder="Alasan rollback…"
                                    value={rollbackReasons[ver.id] ?? ''}
                                    onChange={(e) =>
                                      setRollbackReasons((p) => ({
                                        ...p,
                                        [ver.id]: e.target.value,
                                      }))
                                    }
                                    className="oc-input h-9 w-40 rounded-[4px] px-2.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={busyKey === ver.id}
                                    onClick={() =>
                                      void handleRollback(
                                        ver.id,
                                        `${def.label} v${ver.version_number}`,
                                      )
                                    }
                                    className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium disabled:opacity-60"
                                  >
                                    <RotateCcw className="size-3.5" aria-hidden="true" />
                                    Rollback
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </NextAdminShell>
  );
}
