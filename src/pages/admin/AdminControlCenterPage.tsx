import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Download,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
} from '../../components/ui/d2-icons';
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

type MainTab = 'policies' | 'umk' | 'audit' | 'unsupported';

const RISK_LABEL: Record<string, string> = {
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
  critical: 'Kritis',
};

const RISK_BADGE: Record<string, string> = {
  low: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)]',
  medium: 'border-[var(--info)]/35 bg-[var(--info)]/10 text-[var(--info-fg)]',
  high: 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning-fg)]',
  critical: 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger-fg)]',
};

const VERSION_STATUS_LABEL: Record<string, string> = {
  draft: 'Draf',
  pending_approval: 'Menunggu',
  published: 'Aktif',
  superseded: 'Digantikan',
  rolled_back: 'Dipulihkan',
};

const VERSION_BADGE: Record<string, string> = {
  draft: 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning-fg)]',
  pending_approval: 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning-fg)]',
  published: 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success-fg)]',
  superseded: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)]',
  rolled_back: 'border-[var(--info)]/40 bg-[var(--info)]/10 text-[var(--info-fg)]',
};

const DOMAIN_SHORT: Record<ConfigDomain, string> = {
  company: 'Profil & Cabang',
  billing: 'Tagihan & DP',
  order: 'Pesanan & SLA',
  design: 'Desain & Proof',
  production: 'Produksi & SPK',
  inventory: 'Persediaan',
  notifications: 'Notifikasi',
  hr: 'HR & Absensi',
  payroll: 'Payroll & Upah',
  security: 'Keamanan & Legal',
};

function formatEffectiveValue(def: ConfigDefinition, val: unknown): string {
  if (def.valueType === 'boolean') return val === true || val === 'true' ? 'Aktif' : 'Nonaktif';
  if (Array.isArray(val)) return val.join(', ') || '—';
  const text = String(val ?? def.defaultValue ?? '—');
  return def.unit ? `${text} ${def.unit}` : text;
}

export function AdminControlCenterPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<ConfigSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<MainTab>('policies');
  const [selectedDomain, setSelectedDomain] = useState<ConfigDomain | 'all'>('all');
  const [onlyDrafts, setOnlyDrafts] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const [draftValues, setDraftValues] = useState<Record<string, { value: string; reason: string; source: string }>>({});
  const [rollbackReasons, setRollbackReasons] = useState<Record<string, string>>({});

  // UMK state
  const [showUmkForm, setShowUmkForm] = useState(false);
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
            next[def.key] = {
              value: Array.isArray(eff) ? eff.join(', ') : String(eff ?? ''),
              reason: '',
              source: '',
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
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const domains = useMemo(() => {
    if (!data) return [] as Array<{ domain: ConfigDomain; count: number; drafts: number }>;
    const map = new Map<ConfigDomain, { count: number; drafts: number }>();
    for (const def of data.definitions) {
      const cur = map.get(def.domain) ?? { count: 0, drafts: 0 };
      cur.count += 1;
      if (data.versions.some((v) => v.config_key === def.key && v.status === 'draft')) cur.drafts += 1;
      map.set(def.domain, cur);
    }
    return Array.from(map.entries()).map(([domain, stats]) => ({ domain, ...stats }));
  }, [data]);

  const stats = useMemo(() => {
    const defs = data?.definitions ?? [];
    const versions = data?.versions ?? [];
    const wageRules = data?.wageRules ?? [];
    return {
      totalDefs: defs.length,
      domainCount: domains.length,
      draftCount: versions.filter((v) => v.status === 'draft').length,
      lockedCount: defs.filter((d) => d.lockedGuardrail).length,
      unverifiedUmk: wageRules.filter((r) => r.verification_status !== 'verified').length,
      totalUmk: wageRules.length,
      auditCount: data?.auditLogs.length ?? 0,
      unsupportedCount: data?.unsupportedCapabilities.length ?? 0,
    };
  }, [data, domains.length]);

  const filteredDefs = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.definitions.filter((d) => {
      if (selectedDomain !== 'all' && d.domain !== selectedDomain) return false;
      if (onlyDrafts && !data.versions.some((v) => v.config_key === d.key && v.status === 'draft')) return false;
      if (!q) return true;
      return `${d.key} ${d.label} ${d.description} ${DOMAIN_SHORT[d.domain]}`.toLowerCase().includes(q);
    });
  }, [data, selectedDomain, onlyDrafts, query]);

  const exportConfig = async () => {
    setError('');
    setNotice('');
    setBusyKey('export');
    try {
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
      a.download = `intorma-config-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Pengaturan berhasil diunduh (tanpa kata sandi/kredensial).');
    } finally {
      setBusyKey(null);
    }
  };

  const saveDraft = async (def: ConfigDefinition) => {
    const f = draftValues[def.key];
    if (!f) return;
    setBusyKey(def.key);
    setError('');
    setNotice('');
    try {
      const parsedVal =
        def.valueType === 'boolean'
          ? f.value === 'true'
          : def.valueType === 'integer'
            ? Number.parseInt(f.value, 10)
            : def.valueType === 'decimal'
              ? Number.parseFloat(f.value)
              : def.valueType === 'string_list'
                ? f.value.split(',').map((s) => s.trim()).filter(Boolean)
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
      setNotice(`Draf v${json.draft?.version_number ?? ''} untuk "${def.label}" disimpan. Klik Publikasikan untuk mengaktifkan.`);
      setDraftValues((p) => ({ ...p, [def.key]: { ...f, reason: '', source: '' } }));
      await load();
    } finally {
      setBusyKey(null);
    }
  };

  const publish = async (id: string, label: string) => {
    setBusyKey(id);
    setError('');
    setNotice('');
    try {
      const res = await adminFetch(`/api/admin/config/${encodeURIComponent(id)}/publish`, { method: 'POST' }, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Gagal mempublikasikan kebijakan.');
        return;
      }
      setNotice(`Kebijakan "${label}" aktif berlaku sekarang.`);
      await load();
    } finally {
      setBusyKey(null);
    }
  };

  const rollback = async (id: string, label: string) => {
    const reason = (rollbackReasons[id] ?? '').trim() || 'Pemulihan manual dari Pusat Kebijakan';
    if (reason.length < 5) {
      setError('Alasan pemulihan minimal 5 karakter.');
      return;
    }
    setBusyKey(id);
    setError('');
    setNotice('');
    try {
      const res = await adminFetch(
        `/api/admin/config/${encodeURIComponent(id)}/rollback`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ reason }),
        },
        () => navigate('/admin/login'),
      );
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as { error?: string; restored?: ConfigVersionRecord };
      if (!res.ok) {
        setError(json.error || 'Gagal memulihkan versi.');
        return;
      }
      setNotice(`Versi sebelumnya untuk "${label}" dipulihkan sebagai v${json.restored?.version_number ?? ''}.`);
      setRollbackReasons((p) => ({ ...p, [id]: '' }));
      await load();
    } finally {
      setBusyKey(null);
    }
  };

  const saveUmk = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('umk-save');
    setError('');
    setNotice('');
    try {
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
      setShowUmkForm(false);
      await load();
    } finally {
      setBusyKey(null);
    }
  };

  const openUmkEdit = (r: WageMinimumRule) => {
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
    setShowUmkForm(true);
  };

  return (
    <AdminShell
      active="control-center"
      title="Pusat Kebijakan & UMK"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busyKey === 'export'}
            onClick={() => void exportConfig()}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Ekspor</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Segarkan</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Executive Header & Summary Band */}
        <section className="relative overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/80 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top_left,rgba(249,115,22,0.10),transparent_65%)]"
          />
          <div className="relative flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] dark:border-white/[0.08] p-5 sm:p-6">
            <div>
              <p className="inline-flex items-center gap-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--text-muted)]">
                <ShieldCheck className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                Kendali Kebijakan Bisnis
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium tracking-[-0.03em] text-[var(--text-primary)] sm:text-3xl">
                Pusat Kebijakan &amp; UMK
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
                Ubah aturan operasional tanpa menyentuh kode. Setiap perubahan tersimpan sebagai versi baru dengan riwayat pemulihan aman.
              </p>
            </div>
            {data && (
              <span className="rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.1] bg-[var(--bg-subtle)] dark:bg-[#050506] px-3 py-2 font-mono text-[11px] text-[var(--text-muted)]">
                Sinkronisasi #{data.cacheEpoch}
              </span>
            )}
          </div>

          <div className="relative grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setMainTab('policies');
                setOnlyDrafts(false);
                setSelectedDomain('all');
              }}
              className="cursor-pointer rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--surface)] dark:bg-[#08080b] p-4 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Total Kebijakan</p>
              <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums">{stats.totalDefs}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Tersebar di {stats.domainCount} kategori</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setMainTab('policies');
                setOnlyDrafts(true);
              }}
              className={`cursor-pointer rounded-xl rounded-bl-none border p-4 text-left transition-colors hover:border-[var(--border-strong)] ${
                stats.draftCount > 0
                  ? 'border-[var(--warning)]/40 bg-[var(--warning)]/[0.06]'
                  : 'border-[var(--border)] dark:border-white/[0.08] bg-[var(--surface)] dark:bg-[#08080b]'
              }`}
            >
              <p className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Draf Tertunda
                <Clock3 className={`size-3.5 ${stats.draftCount > 0 ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'}`} aria-hidden="true" />
              </p>
              <p className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${stats.draftCount > 0 ? 'text-[var(--warning-fg)]' : ''}`}>
                {stats.draftCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {stats.draftCount > 0 ? 'Klik untuk meninjau & publikasi' : 'Semua perubahan sudah aktif'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setMainTab('policies');
                setOnlyDrafts(false);
                setSelectedDomain('security');
              }}
              className="cursor-pointer rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--surface)] dark:bg-[#08080b] p-4 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <p className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Dikunci Sistem
                <Lock className="size-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums">{stats.lockedCount}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Keamanan &amp; kepatuhan wajib</p>
            </button>

            <button
              type="button"
              onClick={() => setMainTab('umk')}
              className={`cursor-pointer rounded-xl rounded-bl-none border p-4 text-left transition-colors hover:border-[var(--border-strong)] ${
                stats.unverifiedUmk > 0
                  ? 'border-[var(--warning)]/40 bg-[var(--warning)]/[0.06]'
                  : 'border-[var(--border)] dark:border-white/[0.08] bg-[var(--surface)] dark:bg-[#08080b]'
              }`}
            >
              <p className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                UMK Perlu Cek SK
                {stats.unverifiedUmk > 0 ? (
                  <AlertTriangle className="size-3.5 text-[var(--warning)]" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-3.5 text-[var(--success)]" aria-hidden="true" />
                )}
              </p>
              <p className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${stats.unverifiedUmk > 0 ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>
                {stats.unverifiedUmk}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Dari {stats.totalUmk} aturan upah wilayah</p>
            </button>
          </div>
        </section>

        {/* Clean 4-Tab Bar */}
        <div
          role="tablist"
          aria-label="Bagian Pusat Kebijakan"
          className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-1.5"
        >
          {(
            [
              { id: 'policies', label: 'Kebijakan', badge: stats.totalDefs },
              { id: 'umk', label: 'Acuan UMK', badge: stats.unverifiedUmk > 0 ? `${stats.unverifiedUmk} cek` : stats.totalUmk, warn: stats.unverifiedUmk > 0 },
              { id: 'audit', label: 'Riwayat Audit', badge: stats.auditCount },
              { id: 'unsupported', label: 'Belum Tersedia', badge: stats.unsupportedCount },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mainTab === item.id}
              onClick={() => setMainTab(item.id)}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                mainTab === item.id
                  ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{item.label}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                  mainTab === item.id
                    ? 'bg-black/15 text-[var(--on-accent)]'
                    : 'warn' in item && item.warn
                      ? 'bg-[var(--warning)]/15 text-[var(--warning-fg)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {item.badge}
              </span>
            </button>
          ))}
        </div>

        {notice && (
          <p role="status" className="flex items-center gap-2 rounded-xl border border-[var(--success)]/40 bg-[var(--success)]/10 px-4 py-3 text-xs text-[var(--success-fg)]">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}
        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-3 text-xs text-[var(--danger-fg)]">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        {/* TAB 1: KEBIJAKAN (Two-column master layout) */}
        {mainTab === 'policies' && (
          <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
            {/* Category Sidebar (Desktop) */}
            <aside className="hidden lg:block">
              <div className="sticky top-20 space-y-1 rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-2.5">
                <p className="px-2.5 pb-1 pt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Kategori
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDomain('all');
                    setOnlyDrafts(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    selectedDomain === 'all' && !onlyDrafts
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span>Semua kategori</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-75">{stats.totalDefs}</span>
                </button>
                {domains.map((d) => (
                  <button
                    key={d.domain}
                    type="button"
                    onClick={() => {
                      setSelectedDomain(d.domain);
                      setOnlyDrafts(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      selectedDomain === d.domain
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span className="truncate">{DOMAIN_SHORT[d.domain]}</span>
                    <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] tabular-nums">
                      {d.drafts > 0 && <span className="size-1.5 rounded-full bg-[var(--warning)]" title={`${d.drafts} draf`} />}
                      <span className="opacity-70">{d.count}</span>
                    </span>
                  </button>
                ))}
                <div className="border-t border-[var(--border)] pt-2">
                  <button
                    type="button"
                    onClick={() => setOnlyDrafts((v) => !v)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      onlyDrafts
                        ? 'bg-[var(--warning)]/15 text-[var(--warning-fg)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span>Hanya ada draf</span>
                    <span className="font-mono text-[10px] tabular-nums">{stats.draftCount}</span>
                  </button>
                </div>
              </div>
            </aside>

            {/* Policy List */}
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari nama atau keterangan kebijakan…"
                    aria-label="Cari kebijakan"
                    className="min-h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-xs focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
                  />
                </div>
                <div className="w-full sm:w-48 lg:hidden">
                  <Select
                    aria-label="Filter kategori"
                    value={selectedDomain}
                    onChange={(e) => setSelectedDomain(e.target.value as ConfigDomain | 'all')}
                  >
                    <option value="all">Semua kategori</option>
                    {domains.map((d) => (
                      <option key={d.domain} value={d.domain}>
                        {DOMAIN_SHORT[d.domain]} ({d.count})
                      </option>
                    ))}
                  </Select>
                </div>
                <p className="ml-auto font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {filteredDefs.length} / {stats.totalDefs} kebijakan
                </p>
              </div>

              {loading && !data ? (
                <div className="space-y-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-24 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--bg)]" />
                  ))}
                </div>
              ) : filteredDefs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg)] p-10 text-center text-xs text-[var(--text-muted)]">
                  Tidak ada kebijakan yang cocok dengan filter saat ini.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredDefs.map((def) => {
                    const eff = data?.effective[def.key];
                    const versions = (data?.versions ?? []).filter((v) => v.config_key === def.key);
                    const hasDraft = versions.some((v) => v.status === 'draft');
                    const isOpen = expandedKey === def.key;
                    const f = draftValues[def.key] ?? { value: String(def.defaultValue ?? ''), reason: '', source: '' };
                    const isCustom = eff && eff.source !== 'system_default';

                    return (
                      <article
                        key={def.key}
                        className={`overflow-hidden rounded-2xl rounded-bl-none border transition-colors ${
                          isOpen
                            ? 'border-[var(--accent)]/50 bg-[var(--surface)] dark:bg-[#0c0c10]'
                            : hasDraft
                              ? 'border-[var(--warning)]/40 bg-[var(--bg)] dark:bg-[#0a0a0d]'
                              : 'border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-3 p-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-[var(--text-primary)]">{def.label}</h3>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                                  def.lockedGuardrail
                                    ? 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                                    : RISK_BADGE[def.riskLevel] ?? RISK_BADGE.low
                                }`}
                              >
                                {def.lockedGuardrail && <Lock className="size-2.5" aria-hidden="true" />}
                                {def.lockedGuardrail ? 'Dikunci' : RISK_LABEL[def.riskLevel] ?? def.riskLevel}
                              </span>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] ${
                                  isCustom
                                    ? 'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                                    : 'border-[var(--border)] text-[var(--text-muted)]'
                                }`}
                              >
                                {isCustom ? `Kustom v${eff.versionNumber}` : 'Bawaan'}
                              </span>
                              {hasDraft && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--warning)]/45 bg-[var(--warning)]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--warning-fg)]">
                                  <span className="size-1.5 rounded-full bg-[var(--warning)]" aria-hidden="true" />
                                  Ada draf
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{def.description}</p>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            <div className="text-right">
                              <p className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                                {formatEffectiveValue(def, eff?.value ?? def.defaultValue)}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)]">{DOMAIN_SHORT[def.domain]}</p>
                            </div>
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() => setExpandedKey(isOpen ? null : def.key)}
                              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                            >
                              {def.lockedGuardrail ? 'Detail' : isOpen ? 'Tutup' : hasDraft ? 'Tinjau' : 'Ubah'}
                              {isOpen ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="space-y-4 border-t border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg-subtle)]/70 dark:bg-white/[0.02] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                              <span>
                                Kunci sistem: <code className="font-mono text-[var(--text-secondary)]">{def.key}</code>
                              </span>
                              <span>
                                Kategori: <strong className="font-medium text-[var(--text-secondary)]">{CONFIG_DOMAIN_LABELS[def.domain]}</strong>
                              </span>
                            </div>

                            {def.lockedGuardrail ? (
                              <p className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-xs text-[var(--text-secondary)]">
                                <Lock className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                                Aturan keamanan &amp; kepatuhan wajib ini dikunci oleh sistem agar tidak bisa dinonaktifkan tanpa sengaja.
                              </p>
                            ) : (
                              <div className="grid gap-2.5 sm:grid-cols-2">
                                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                                  Nilai baru{def.unit ? ` (${def.unit})` : ''}
                                  {def.valueType === 'boolean' ? (
                                    <Select
                                      aria-label={`Nilai baru ${def.label}`}
                                      value={f.value}
                                      onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, value: e.target.value } }))}
                                    >
                                      <option value="true">Aktif (Ya)</option>
                                      <option value="false">Nonaktif (Tidak)</option>
                                    </Select>
                                  ) : (
                                    <input
                                      type={def.valueType === 'integer' || def.valueType === 'decimal' ? 'number' : 'text'}
                                      step={def.valueType === 'decimal' ? 'any' : def.valueType === 'integer' ? '1' : undefined}
                                      value={f.value}
                                      onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, value: e.target.value } }))}
                                      className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--text-primary)]"
                                    />
                                  )}
                                </label>
                                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                                  Alasan perubahan
                                  <input
                                    placeholder="Contoh: penyesuaian jam sibuk akhir tahun"
                                    value={f.reason}
                                    onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, reason: e.target.value } }))}
                                    className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]"
                                  />
                                </label>
                                {def.riskLevel === 'critical' && (
                                  <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)] sm:col-span-2">
                                    Nomor / URL dokumen pendukung (wajib untuk kebijakan kritis)
                                    <input
                                      placeholder="Mis. SK internal atau tautan regulasi resmi"
                                      value={f.source}
                                      onChange={(e) => setDraftValues((p) => ({ ...p, [def.key]: { ...f, source: e.target.value } }))}
                                      className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]"
                                    />
                                  </label>
                                )}
                                <div className="flex flex-wrap gap-2 sm:col-span-2">
                                  <button
                                    type="button"
                                    disabled={busyKey === def.key}
                                    onClick={() => void saveDraft(def)}
                                    className="min-h-10 cursor-pointer rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-60"
                                  >
                                    {busyKey === def.key ? 'Menyimpan…' : 'Simpan Draf'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedKey(null)}
                                    className="min-h-10 cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--text-secondary)]"
                                  >
                                    Tutup
                                  </button>
                                </div>
                              </div>
                            )}

                            {versions.length > 0 && (
                              <div className="space-y-2 border-t border-[var(--border)] pt-3">
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                                  Riwayat Versi ({versions.length})
                                </p>
                                <div className="space-y-1.5">
                                  {versions.slice(0, 5).map((ver) => (
                                    <div
                                      key={ver.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono font-semibold">v{ver.version_number}</span>
                                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${VERSION_BADGE[ver.status] ?? VERSION_BADGE.superseded}`}>
                                          {VERSION_STATUS_LABEL[ver.status] ?? ver.status}
                                        </span>
                                        <span className="font-mono text-[var(--text-primary)]">
                                          {formatEffectiveValue(def, ver.value_json)}
                                        </span>
                                        <span className="text-[11px] text-[var(--text-muted)]">
                                          · {tanggalJam(ver.effective_from)}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2">
                                        {ver.status === 'draft' && (
                                          <button
                                            type="button"
                                            disabled={busyKey === ver.id}
                                            onClick={() => void publish(ver.id, def.label)}
                                            className="min-h-8 cursor-pointer rounded-md bg-[var(--accent)] px-3 text-[11px] font-semibold text-[var(--on-accent)] disabled:opacity-60"
                                          >
                                            {busyKey === ver.id ? 'Memproses…' : 'Publikasikan'}
                                          </button>
                                        )}
                                        {ver.status === 'published' && !def.lockedGuardrail && (
                                          <>
                                            <input
                                              value={rollbackReasons[ver.id] ?? ''}
                                              onChange={(e) => setRollbackReasons((p) => ({ ...p, [ver.id]: e.target.value }))}
                                              placeholder="Alasan pulihkan (opsional)"
                                              className="min-h-8 w-40 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-2 text-[11px]"
                                            />
                                            <button
                                              type="button"
                                              disabled={busyKey === ver.id}
                                              onClick={() => void rollback(ver.id, def.label)}
                                              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md border border-[var(--border-strong)] px-2.5 text-[11px] font-medium hover:bg-[var(--surface-hover)] disabled:opacity-60"
                                            >
                                              <RotateCcw className="size-3" aria-hidden="true" />
                                              Pulihkan
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ACUAN UMK */}
        {mainTab === 'umk' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {stats.unverifiedUmk > 0 ? (
                <p className="flex items-center gap-2 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-2.5 text-xs text-[var(--warning-fg)]">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>{stats.unverifiedUmk} wilayah</strong> masih berstatus draf — cocokkan nominal dengan SK Gubernur asli sebelum memverifikasi.
                  </span>
                </p>
              ) : (
                <p className="flex items-center gap-2 text-xs text-[var(--success-fg)]">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Seluruh acuan UMK telah terverifikasi SK resmi.
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  if (showUmkForm && !umkId) setShowUmkForm(false);
                  else {
                    setUmkId('');
                    setShowUmkForm(true);
                  }
                }}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {showUmkForm && !umkId ? 'Tutup Form' : 'Tambah Aturan UMK'}
              </button>
            </div>

            {showUmkForm && (
              <form
                onSubmit={saveUmk}
                className="grid gap-3 rounded-2xl rounded-bl-none border border-[var(--accent)]/40 bg-[var(--surface)] dark:bg-[#0c0c10] p-5 sm:grid-cols-2 lg:grid-cols-4"
              >
                <h3 className="text-sm font-semibold sm:col-span-2 lg:col-span-4">
                  {umkId ? `Perbarui & Verifikasi SK — ${umkRegName}` : 'Tambah Aturan UMK / UMP Daerah'}
                </h3>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Kode provinsi
                  <input required value={umkProvCode} onChange={(e) => setUmkProvCode(e.target.value)} className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--text-primary)]" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Nama provinsi
                  <input required value={umkProvName} onChange={(e) => setUmkProvName(e.target.value)} className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Kode kota/kabupaten
                  <input required value={umkRegCode} onChange={(e) => setUmkRegCode(e.target.value)} className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--text-primary)]" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Nama kota/kabupaten
                  <input required value={umkRegName} onChange={(e) => setUmkRegName(e.target.value)} className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Jenis upah minimum
                  <Select aria-label="Jenis upah minimum" value={umkType} onChange={(e) => setUmkType(e.target.value as typeof umkType)}>
                    <option value="UMK">UMK (Kabupaten/Kota)</option>
                    <option value="UMP">UMP (Provinsi)</option>
                    <option value="UMSP">UMSP (Sektoral Provinsi)</option>
                    <option value="UMSK">UMSK (Sektoral Kab/Kota)</option>
                  </Select>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Nominal (Rp)
                  <input required type="number" min={0} value={umkAmount} onChange={(e) => setUmkAmount(e.target.value)} className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--text-primary)]" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Berlaku mulai
                  <input required type="date" value={umkValidFrom} onChange={(e) => setUmkValidFrom(e.target.value)} className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                  Status verifikasi
                  <Select aria-label="Status verifikasi SK" value={umkStatus} onChange={(e) => setUmkStatus(e.target.value as typeof umkStatus)}>
                    <option value="draft">Draf (perlu verifikasi SK)</option>
                    <option value="verified">Terverifikasi SK resmi</option>
                    <option value="superseded">Digantikan</option>
                  </Select>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)] sm:col-span-2">
                  Nomor SK Gubernur (wajib saat terverifikasi)
                  <input value={umkDecree} onChange={(e) => setUmkDecree(e.target.value)} placeholder="Contoh: Keputusan Gubernur Kalbar No. ..." className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]" />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-[var(--text-secondary)] sm:col-span-2">
                  URL dokumen sumber resmi (wajib saat terverifikasi)
                  <input value={umkSourceUrl} onChange={(e) => setUmkSourceUrl(e.target.value)} placeholder="https://..." className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]" />
                </label>
                <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                  <button
                    type="submit"
                    disabled={busyKey === 'umk-save'}
                    className="min-h-10 cursor-pointer rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-60"
                  >
                    {busyKey === 'umk-save' ? 'Menyimpan…' : umkId ? 'Simpan Perubahan' : 'Simpan Aturan UMK'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUmkForm(false);
                      setUmkId('');
                    }}
                    className="min-h-10 cursor-pointer rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Batal
                  </button>
                </div>
              </form>
            )}

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(data?.wageRules ?? []).map((r) => {
                const verified = r.verification_status === 'verified';
                return (
                  <article
                    key={r.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{r.regency_name}</h3>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {r.province_name} · <span className="font-mono">{r.minimum_type}</span>
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${
                            verified
                              ? 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success-fg)]'
                              : 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning-fg)]'
                          }`}
                        >
                          {verified ? 'Terverifikasi SK' : 'Perlu cek SK'}
                        </span>
                      </div>
                      <p className="font-display text-2xl font-semibold tracking-tight tabular-nums text-[var(--accent)]">
                        {rupiah(r.amount)}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Berlaku sejak {r.valid_from}
                        {r.decree_number ? ` · SK: ${r.decree_number}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openUmkEdit(r)}
                      className="min-h-9 w-full cursor-pointer rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                    >
                      {verified ? 'Edit Aturan' : 'Verifikasi SK'}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: RIWAYAT AUDIT */}
        {mainTab === 'audit' && (
          <div className="overflow-x-auto rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Aksi</th>
                  <th className="px-4 py-3">Kebijakan</th>
                  <th className="px-4 py-3">Oleh</th>
                  <th className="px-4 py-3">Alasan / Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(data?.auditLogs ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      Belum ada riwayat perubahan kebijakan tercatat.
                    </td>
                  </tr>
                ) : (
                  (data?.auditLogs ?? []).slice(0, 80).map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--surface-hover)]/40">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                        {tanggalJam(log.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-primary)]">{log.config_key}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{log.actor}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{log.reason || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: BELUM TERSEDIA */}
        {mainTab === 'unsupported' && (
          <div className="grid gap-3 md:grid-cols-2">
            {(data?.unsupportedCapabilities ?? []).map((cap) => (
              <article
                key={cap.id}
                className="rounded-2xl rounded-bl-none border border-dashed border-[var(--border-strong)]/60 bg-[var(--bg)] dark:bg-[#0a0a0d] p-5 text-xs"
              >
                <span className="inline-block rounded-md border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--warning-fg)]">
                  Perlu pengembangan
                </span>
                <h3 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">{cap.title}</h3>
                <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{cap.reason}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
