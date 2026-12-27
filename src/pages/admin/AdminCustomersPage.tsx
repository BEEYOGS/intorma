import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, RotateCw, Search, Sparkles, X } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { AppLink } from '../../lib/router';
import { api } from '../../lib/api';
import { rupiah, tanggal, tanggalJam, waHref, normalizeWA } from '../../lib/format';
import { copyText } from '../../lib/clipboard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import type { CustomerFollowUp, CustomerFollowUpOutcome, CustomerSummary } from '../../lib/types';
import { BADGE_TONE_CLASS, evaluateCustomerBadges } from '../../lib/customer-badges';
import { buildReorderHref } from '../../lib/reorder';
import type { CustomerSegment } from '../../lib/crm-segment';
import {
  FOLLOW_UP_NOTE_MAX,
  FOLLOW_UP_OUTCOME_META,
  FOLLOW_UP_OUTCOME_OPTIONS,
  followUpOutcomeLabel,
  indexCustomerFollowUps,
  parseCustomerFollowUpInput,
  summarizeCustomerFollowUps,
  type FollowUpOutcomeTone,
} from '../../lib/customer-followup';
import {
  buildCustomerIntel,
  compareCustomerIntelPriority,
  summarizeCustomerIntel,
  type CustomerIntel,
} from '../../lib/customer-intel';

const SEGMENT_FILTERS: ReadonlyArray<{ id: CustomerSegment | 'SEMUA'; label: string }> = [
  { id: 'SEMUA', label: 'Semua' },
  { id: 'VIP', label: 'VIP' },
  { id: 'Repeat', label: 'Repeat' },
  { id: 'Berisiko', label: 'Berisiko' },
  { id: 'Baru', label: 'Baru' },
];

const SORT_OPTIONS = [
  { id: 'prioritas', label: 'Prioritas follow-up' },
  { id: 'belanja', label: 'Belanja tertinggi' },
  { id: 'terbaru', label: 'Terakhir order' },
] as const;

type CustomerSortMode = (typeof SORT_OPTIONS)[number]['id'];

const SEGMENT_TONE_CLASS: Record<CustomerSegment, string> = {
  VIP: 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning-fg)]',
  Repeat: 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success-fg)]',
  Berisiko: 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger-fg)]',
  Baru: 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
};

const PRIORITY_TONE_CLASS: Record<CustomerIntel['priority'], string> = {
  TINGGI: 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger-fg)]',
  SEDANG: 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning-fg)]',
  RENDAH: 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]',
};

const FOLLOW_UP_TONE_CLASS: Record<FollowUpOutcomeTone, string> = {
  neutral: 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
  success: 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success-fg)]',
  warning: 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning-fg)]',
  danger: 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger-fg)]',
};

const filterChipClass = (active: boolean) =>
  `inline-flex min-h-11 items-center gap-1.5 rounded-md rounded-bl-none border px-3 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
    active
      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent-on-soft)]'
      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
  }`;

export function AdminCustomersPage() {
  const { data, loading, error, reload } = useAdminData();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);
  const [segmentFilter, setSegmentFilter] = useState<CustomerSegment | 'SEMUA'>('SEMUA');
  const [sortMode, setSortMode] = useState<CustomerSortMode>('prioritas');
  const [copiedFollowUp, setCopiedFollowUp] = useState<string | null>(null);
  const [copyFollowUpError, setCopyFollowUpError] = useState('');
  const [savedFollowUps, setSavedFollowUps] = useState<CustomerFollowUp[]>([]);
  const [followUpOutcome, setFollowUpOutcome] = useState<CustomerFollowUpOutcome>('terhubung');
  const [followUpNote, setFollowUpNote] = useState('');
  const [followUpNextDate, setFollowUpNextDate] = useState('');
  const [followUpSaving, setFollowUpSaving] = useState(false);
  const [followUpError, setFollowUpError] = useState('');
  const [followUpSaved, setFollowUpSaved] = useState(false);

  const customers = data?.customers ?? [];
  const services = data?.services ?? [];
  const settings = data?.settings;

  const intelNow = useMemo(() => new Date(), [customers]);
  const intelByWa = useMemo(() => {
    const map = new Map<string, CustomerIntel>();
    for (const customer of customers) {
      map.set(customer.wa, buildCustomerIntel(customer, intelNow));
    }
    return map;
  }, [customers, intelNow]);
  const intelSummary = useMemo(
    () => summarizeCustomerIntel(customers, intelNow),
    [customers, intelNow],
  );
  const segmentCounts = useMemo(() => {
    const counts: Record<CustomerSegment, number> = { VIP: 0, Repeat: 0, Berisiko: 0, Baru: 0 };
    for (const intel of intelByWa.values()) counts[intel.segment.id] += 1;
    return counts;
  }, [intelByWa]);
  const selectedIntel = selectedCustomer
    ? (intelByWa.get(selectedCustomer.wa) ?? buildCustomerIntel(selectedCustomer, intelNow))
    : null;
  const canManageFollowUps = data?.canFollowUpCustomers === true;
  const todayDateInput = intelNow.toISOString().slice(0, 10);
  const followUpByIdx = useMemo(
    () => indexCustomerFollowUps(savedFollowUps),
    [savedFollowUps],
  );
  const selectedFollowUps = useMemo(() => {
    if (!selectedCustomer) return [];
    const key = normalizeWA(selectedCustomer.wa) || selectedCustomer.wa;
    return followUpByIdx.get(key) ?? [];
  }, [followUpByIdx, selectedCustomer]);
  const followUpSummary = useMemo(
    () => summarizeCustomerFollowUps(savedFollowUps, intelNow),
    [savedFollowUps, intelNow],
  );

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setSavedFollowUps(data?.customerFollowUps ?? []);
  }, [data?.customerFollowUps]);

  useEffect(() => {
    if (!selectedCustomer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCustomer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCustomer]);

  useEffect(() => {
    setCopiedFollowUp(null);
    setCopyFollowUpError('');
    setFollowUpOutcome('terhubung');
    setFollowUpNote('');
    setFollowUpNextDate('');
    setFollowUpError('');
    setFollowUpSaved(false);
  }, [selectedCustomer?.wa]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    const list = customers.filter((c) => {
      if (q && !`${c.name} ${c.wa}`.toLowerCase().includes(q)) return false;
      if (segmentFilter === 'SEMUA') return true;
      return intelByWa.get(c.wa)?.segment.id === segmentFilter;
    });
    const sorted = [...list];
    if (sortMode === 'prioritas') {
      sorted.sort((a, b) => {
        const ai = intelByWa.get(a.wa);
        const bi = intelByWa.get(b.wa);
        if (!ai || !bi) return 0;
        const diff = compareCustomerIntelPriority(ai, bi);
        return diff !== 0 ? diff : a.name.localeCompare(b.name, 'id');
      });
    } else if (sortMode === 'belanja') {
      sorted.sort((a, b) => b.spent - a.spent || b.orders - a.orders);
    } else {
      sorted.sort((a, b) => (Date.parse(b.last_at) || 0) - (Date.parse(a.last_at) || 0));
    }
    return sorted;
  }, [customers, debouncedQuery, segmentFilter, sortMode, intelByWa]);

  const visible = useMemo(() => {
    if (showAll || filtered.length <= 20) return filtered;
    return filtered.slice(0, 20);
  }, [filtered, showAll]);

  const duplicates = useMemo(() => {
    const groups = new Map<string, CustomerSummary[]>();
    for (const c of customers) {
      const key = normalizeWA(c.wa) || c.wa;
      if (!key) continue;
      const list = groups.get(key) ?? [];
      list.push(c);
      groups.set(key, list);
    }
    return [...groups.entries()].filter(([, list]) => list.length > 1);
  }, [customers]);

  const kpis = useMemo(() => {
    const repeatCount = customers.filter((c) => c.orders >= 2).length;
    const totalSpent = customers.reduce((sum, c) => sum + c.spent, 0);
    const totalDue = customers.reduce((sum, c) => sum + c.due, 0);
    return {
      total: customers.length,
      repeatCount,
      totalSpent,
      totalDue,
    };
  }, [customers]);

  const reorderLinkFor = (order: CustomerSummary['history'][number]) => {
    if (!settings?.reorderEnabled) return null;
    const service = services.find((s) => s.id === order.service_id);
    return service ? buildReorderHref(service, order) : null;
  };

  const resetDiscoveryFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setSegmentFilter('SEMUA');
    setSortMode('prioritas');
  };

  const handleCopyFollowUp = async (wa: string, message: string) => {
    const result = await copyText(message);
    if (result.ok) {
      setCopiedFollowUp(wa);
      setCopyFollowUpError('');
      return;
    }
    setCopiedFollowUp(null);
    setCopyFollowUpError(
      result.reason === 'denied'
        ? 'Izin clipboard ditolak browser. Salin manual dari draf di atas.'
        : 'Gagal menyalin otomatis. Salin manual dari draf di atas.',
    );
  };

  const handleSubmitFollowUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedCustomer || followUpSaving) return;
    const parsed = parseCustomerFollowUpInput(
      {
        outcome: followUpOutcome,
        note: followUpNote,
        nextFollowUpAt: followUpNextDate || null,
      },
      new Date(),
    );
    if (!parsed.ok) {
      setFollowUpSaved(false);
      setFollowUpError(parsed.error);
      return;
    }
    setFollowUpSaving(true);
    setFollowUpError('');
    setFollowUpSaved(false);
    try {
      const res = await api.adminCreateCustomerFollowUp({
        customerWa: selectedCustomer.wa,
        outcome: parsed.value.outcome,
        note: parsed.value.note,
        nextFollowUpAt: parsed.value.nextFollowUpAt,
      });
      setSavedFollowUps((prev) => [
        res.followUp,
        ...prev.filter((row) => row.id !== res.followUp.id),
      ]);
      setFollowUpOutcome('terhubung');
      setFollowUpNote('');
      setFollowUpNextDate('');
      setFollowUpSaved(true);
    } catch (err) {
      setFollowUpError(
        err instanceof Error ? err.message : 'Gagal menyimpan catatan follow-up.',
      );
    } finally {
      setFollowUpSaving(false);
    }
  };

  return (
    <AdminShell active="customers" title="Pelanggan">
      <div className="space-y-6">
        {/* KPI Strip (Geist × Nyx × in.torma rounded-bl-none) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--border)] dark:bg-white/[0.08]">
          <div className="bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Total Pelanggan</p>
            <p className="mt-1.5 font-display text-2xl sm:text-3xl font-medium tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
              {kpis.total}
            </p>
          </div>
          <div className="bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Pelanggan Repeat (2+)</p>
            <p className="mt-1.5 font-display text-2xl sm:text-3xl font-medium tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
              {kpis.repeatCount}
            </p>
          </div>
          <div className="bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Total Belanja Lunas</p>
            <p className="mt-1.5 font-display text-xl sm:text-2xl font-medium tracking-[-0.03em] tabular-nums truncate text-[var(--success-fg)]">
              {rupiah(kpis.totalSpent)}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-3.5 sm:p-4 min-w-0">
            <p className="text-xs text-[var(--text-muted)]">Tagihan Tertunda</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums truncate text-[var(--warning-fg)]">
              {rupiah(kpis.totalDue)}
            </p>
          </div>
        </section>

        {/* Intelijen Pelanggan (RFM · Churn · Follow-up) */}
        <section
          aria-labelledby="customer-intel-title"
          className="relative overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 sm:p-5"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/80 to-transparent"
          />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Customer Intelligence
              </p>
              <h2
                id="customer-intel-title"
                className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <Sparkles aria-hidden="true" className="size-4 text-[var(--accent)]" />
                Intelijen Pelanggan
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Skor RFM, risiko churn, dan draf follow-up WhatsApp dihitung otomatis dari riwayat
                pesanan.
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              {intelSummary.total} pelanggan
            </span>
          </div>
          <div
            className={`mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--border)] dark:bg-white/[0.08] ${
              canManageFollowUps ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
            }`}
          >
            <div className="min-w-0 bg-[var(--bg-subtle)] dark:bg-[#08080b] p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Perlu Follow-Up
              </p>
              <p className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                {intelSummary.needFollowUp}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {intelSummary.highPriority} prioritas tinggi
              </p>
            </div>
            <div className="min-w-0 bg-[var(--bg-subtle)] dark:bg-[#08080b] p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Risiko Churn Tinggi
              </p>
              <p className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] tabular-nums text-[var(--danger-fg)]">
                {intelSummary.atRisk}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                belum order &gt; 2 siklus
              </p>
            </div>
            <div className="min-w-0 bg-[var(--bg-subtle)] dark:bg-[#08080b] p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Pelanggan VIP
              </p>
              <p className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] tabular-nums text-[var(--warning-fg)]">
                {intelSummary.vip}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                prioritas retensi
              </p>
            </div>
            {canManageFollowUps && (
              <div className="min-w-0 bg-[var(--bg-subtle)] dark:bg-[#08080b] p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Jurnal Follow-Up
                </p>
                <p className="mt-1 font-display text-2xl font-medium tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                  {followUpSummary.total}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {followUpSummary.overdue} terlambat · {followUpSummary.dueSoon} jatuh tempo
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-muted)]">
            Data agregat pelanggan otomatis disusun dari nomor WhatsApp setiap pesanan.
          </p>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau nomor WhatsApp..."
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            />
          </div>
        </div>

        {/* Filter segmen & urutan intelijen */}
        <div className="space-y-2.5 rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg-subtle)] dark:bg-[#08080b] p-3">
          <div
            role="group"
            aria-label="Filter segmen pelanggan"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Segmen
            </span>
            {SEGMENT_FILTERS.map((option) => {
              const count =
                option.id === 'SEMUA' ? customers.length : segmentCounts[option.id];
              const active = segmentFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSegmentFilter(option.id)}
                  className={filterChipClass(active)}
                >
                  {option.label}
                  <span className="font-mono text-[10px] tabular-nums opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
          <div
            role="group"
            aria-label="Urutkan pelanggan"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Urutkan
            </span>
            {SORT_OPTIONS.map((option) => {
              const active = sortMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSortMode(option.id)}
                  className={filterChipClass(active)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Duplikat nomor WA */}
        {duplicates.length > 0 && (
          <div className="rounded-md border border-[var(--warning-fg)]/40 bg-[var(--warning-fg)]/5 p-3 text-xs text-[var(--text-secondary)]">
            <p className="font-medium text-[var(--warning-fg)]">
              Peringatan: {duplicates.length} nomor WhatsApp terdeteksi duplikat.
            </p>
            <ul className="mt-1.5 space-y-0.5">
              {duplicates.slice(0, 5).map(([wa, list]) => (
                <li key={wa} className="font-mono">
                  {wa} — {list.map((c) => c.name).join(', ')}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Customers Table */}
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : error ? (
          <ErrorState description={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Belum ada pelanggan cocok"
            description={
              segmentFilter !== 'SEMUA' || debouncedQuery
                ? 'Tidak ada pelanggan yang cocok dengan pencarian atau segmen terpilih. Reset filter untuk melihat semua pelanggan.'
                : 'Pelanggan baru otomatis tercatat saat mereka membuat pesanan pertama.'
            }
            actionLabel={
              segmentFilter !== 'SEMUA' || debouncedQuery ? 'Reset pencarian & filter' : undefined
            }
            onAction={
              segmentFilter !== 'SEMUA' || debouncedQuery ? resetDiscoveryFilters : undefined
            }
          />
        ) : (
          <>
            {/* Mobile Customer Cards */}
            <div className="md:hidden space-y-3">
              {visible.map((cust) => {
                const intel = intelByWa.get(cust.wa);
                return (
                  <button
                    key={cust.wa}
                    type="button"
                    onClick={() => setSelectedCustomer(cust)}
                    className="w-full text-left rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-4 space-y-2.5 hover:border-[var(--accent)]/60 cursor-pointer transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-[var(--text-primary)] truncate">
                          {cust.name}
                        </p>
                        <p className="font-mono text-xs text-[var(--text-muted)]">{cust.wa}</p>
                      </div>
                      {intel && (
                        <span
                          className={`shrink-0 rounded-md rounded-bl-none border px-1.5 py-0.5 text-[10px] font-medium ${SEGMENT_TONE_CLASS[intel.segment.id]}`}
                        >
                          {intel.segment.label}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-2.5 text-xs">
                      <div>
                        <p className="text-[11px] text-[var(--text-muted)]">Belanja Lunas</p>
                        <p className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                          {rupiah(cust.spent)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-[var(--text-muted)]">{cust.orders} order · Terakhir</p>
                        <p className="font-mono text-[var(--text-secondary)]">
                          {tanggal(cust.last_at)}
                        </p>
                      </div>
                    </div>
                    {intel && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-[10px] text-[var(--text-muted)]">
                        <span className="font-mono tabular-nums">
                          RFM {intel.rfm.total}/15 · Risiko churn {intel.churn.riskScore}%
                        </span>
                        <span
                          className={`rounded-md rounded-bl-none border px-1.5 py-0.5 font-medium ${PRIORITY_TONE_CLASS[intel.priority]}`}
                        >
                          {intel.priorityLabel}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Desktop Customer Table */}
            <div className="hidden md:block overflow-x-auto rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] font-medium text-[var(--text-muted)]">
                    <th className="py-3 px-4">Pelanggan</th>
                    <th className="py-3 px-4">WhatsApp</th>
                    <th className="py-3 px-4">Total Pesanan</th>
                    <th className="py-3 px-4">Belanja Lunas</th>
                    <th className="py-3 px-4">Belum Lunas</th>
                    <th className="py-3 px-4">Terakhir Order</th>
                    <th className="py-3 px-4">Intelijen</th>
                    <th className="py-3 px-4 text-right">Riwayat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-sm">
                  {visible.map((cust) => {
                    const intel = intelByWa.get(cust.wa);
                    return (
                    <tr
                      key={cust.wa}
                      onClick={() => setSelectedCustomer(cust)}
                      className="hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--text-primary)]">{cust.name}</p>
                        {(() => {
                          const badges = evaluateCustomerBadges(cust);
                          if (badges.length > 0) {
                            return (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {badges.slice(0, 3).map((badge) => (
                                  <span
                                    key={badge.id}
                                    title={badge.reason}
                                    className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${BADGE_TONE_CLASS[badge.tone]}`}
                                  >
                                    {badge.label}
                                  </span>
                                ))}
                              </div>
                            );
                          }
                          return cust.orders >= 2 ? (
                            <p className="text-[11px] text-[var(--success-fg)]">
                              Pelanggan repeat
                            </p>
                          ) : null;
                        })()}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-[var(--text-secondary)]">
                        {cust.wa}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-primary)]">
                        {cust.orders} ({cust.paid_orders} lunas)
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-primary)]">
                        {rupiah(cust.spent)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums">
                        {cust.due > 0 ? (
                          <span className="text-[var(--warning-fg)]">{rupiah(cust.due)}</span>
                        ) : (
                          <span className="text-[var(--text-muted)]">{rupiah(0)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-[var(--text-muted)]">
                        {tanggal(cust.last_at)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {intel ? (
                          <div className="space-y-1">
                            <span
                              className={`inline-flex rounded-md rounded-bl-none border px-1.5 py-0.5 text-[10px] font-medium ${SEGMENT_TONE_CLASS[intel.segment.id]}`}
                            >
                              {intel.segment.label}
                            </span>
                            <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                              RFM {intel.rfm.total}/15 · Churn {intel.churn.riskScore}%
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          Lihat →
                        </span>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length > 20 && !showAll && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Tampilkan semua ({filtered.length})
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Customer History Drawer */}
      {selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCustomer(null);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-[var(--bg)] border-l border-[var(--border)] h-full overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                  {selectedCustomer.name}
                </h2>
                <p className="font-mono text-xs text-[var(--text-muted)]">{selectedCustomer.wa}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Tutup detail pelanggan"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md rounded-bl-none text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md rounded-bl-none border border-[var(--border)] bg-[var(--border)] text-xs">
              <div className="bg-[var(--bg-subtle)] p-3">
                <span className="text-[var(--text-muted)]">Total Belanja</span>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                  {rupiah(selectedCustomer.spent)}
                </p>
              </div>
              <div className="bg-[var(--bg-subtle)] p-3">
                <span className="text-[var(--text-muted)]">Tagihan Aktif</span>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--warning-fg)]">
                  {rupiah(selectedCustomer.due)}
                </p>
              </div>
            </div>

            {selectedIntel && (
              <section
                aria-labelledby="customer-intel-drawer-title"
                className="mt-4 space-y-3 rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg-subtle)] dark:bg-[#08080b] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                      Intelijen Pelanggan
                    </p>
                    <h3
                      id="customer-intel-drawer-title"
                      className="mt-1 text-sm font-semibold text-[var(--text-primary)]"
                    >
                      {selectedIntel.segment.label}
                    </h3>
                  </div>
                  <span
                    className={`inline-flex rounded-md rounded-bl-none border px-2 py-0.5 text-[10px] font-medium ${PRIORITY_TONE_CLASS[selectedIntel.priority]}`}
                  >
                    {selectedIntel.priorityLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg rounded-bl-none border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      Skor RFM
                    </p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                      {selectedIntel.rfm.total}
                      <span className="text-xs text-[var(--text-muted)]">/15</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      R{selectedIntel.rfm.r} · F{selectedIntel.rfm.f} · M{selectedIntel.rfm.m} ·{' '}
                      {selectedIntel.rfm.label}
                    </p>
                  </div>
                  <div className="rounded-lg rounded-bl-none border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      Risiko Churn
                    </p>
                    <p
                      className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                        selectedIntel.churn.band === 'BERISIKO'
                          ? 'text-[var(--danger-fg)]'
                          : selectedIntel.churn.band === 'PERHATIAN'
                            ? 'text-[var(--warning-fg)]'
                            : 'text-[var(--success-fg)]'
                      }`}
                    >
                      {selectedIntel.churn.riskScore}%
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {selectedIntel.churn.label} · siklus {selectedIntel.avgCycleDays} hari
                    </p>
                  </div>
                </div>

                <div>
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]"
                    role="progressbar"
                    aria-label={`Risiko churn ${selectedCustomer.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={selectedIntel.churn.riskScore}
                  >
                    <div
                      className={`h-full rounded-full ${
                        selectedIntel.churn.band === 'BERISIKO'
                          ? 'bg-[var(--danger)]'
                          : selectedIntel.churn.band === 'PERHATIAN'
                            ? 'bg-[var(--warning)]'
                            : 'bg-[var(--success)]'
                      }`}
                      style={{ width: `${selectedIntel.churn.riskScore}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {selectedIntel.priorityReason} {selectedIntel.segment.actionHint}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {selectedIntel.daysSinceLastOrder} hari sejak order terakhir ·{' '}
                    {selectedIntel.churn.recommendedAction}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Draf Follow-Up WhatsApp
                  </p>
                  <p className="rounded-lg rounded-bl-none border border-[var(--border)] bg-[var(--bg)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {selectedIntel.followUpMessage}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={waHref(selectedCustomer.wa, selectedIntel.followUpMessage)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md rounded-bl-none bg-[image:var(--gradient-brand)] px-3.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      Kirim via WhatsApp
                      <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyFollowUp(selectedCustomer.wa, selectedIntel.followUpMessage)
                      }
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md rounded-bl-none border border-[var(--border)] bg-[var(--bg)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                    >
                      {copiedFollowUp === selectedCustomer.wa ? 'Tersalin!' : 'Salin draf'}
                    </button>
                  </div>
                  <span role="status" className="sr-only">
                    {copiedFollowUp === selectedCustomer.wa
                      ? 'Draf follow-up tersalin ke clipboard.'
                      : ''}
                  </span>
                  {copyFollowUpError && (
                    <p role="alert" className="text-[11px] text-[var(--danger-fg)]">
                      {copyFollowUpError}
                    </p>
                  )}
                </div>
              </section>
            )}

            <section
              aria-labelledby="customer-followup-title"
              className="mt-4 space-y-3 rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg-subtle)] dark:bg-[#08080b] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Jurnal Follow-Up
                  </p>
                  <h3
                    id="customer-followup-title"
                    className="mt-1 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Riwayat Kontak ({selectedFollowUps.length})
                  </h3>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Tersimpan di server
                </span>
              </div>

              {canManageFollowUps ? (
                <form onSubmit={handleSubmitFollowUp} className="space-y-2.5" noValidate>
                  <div>
                    <label
                      htmlFor="customer-followup-outcome"
                      className="block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Hasil follow-up
                    </label>
                    <select
                      id="customer-followup-outcome"
                      value={followUpOutcome}
                      onChange={(e) => setFollowUpOutcome(e.target.value as CustomerFollowUpOutcome)}
                      className="mt-1 min-h-11 w-full rounded-md rounded-bl-none border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      {FOLLOW_UP_OUTCOME_OPTIONS.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label} — {option.hint}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="customer-followup-note"
                      className="block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Catatan
                    </label>
                    <textarea
                      id="customer-followup-note"
                      value={followUpNote}
                      onChange={(e) => setFollowUpNote(e.target.value)}
                      maxLength={FOLLOW_UP_NOTE_MAX}
                      rows={2}
                      placeholder="Mis. minta dihubungi lagi minggu depan."
                      className="mt-1 min-h-11 w-full rounded-md rounded-bl-none border border-[var(--border)] bg-[var(--bg)] p-2.5 text-base sm:text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    />
                    <p className="mt-1 text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {followUpNote.length}/{FOLLOW_UP_NOTE_MAX}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor="customer-followup-next"
                        className="block text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        Jadwal berikutnya (opsional)
                      </label>
                      <input
                        id="customer-followup-next"
                        type="date"
                        value={followUpNextDate}
                        min={todayDateInput}
                        onChange={(e) => setFollowUpNextDate(e.target.value)}
                        className="mt-1 min-h-11 w-full rounded-md rounded-bl-none border border-[var(--border)] bg-[var(--bg)] px-3 text-base sm:text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={followUpSaving}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md rounded-bl-none bg-[image:var(--gradient-brand)] px-4 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                    >
                      {followUpSaving ? 'Menyimpan…' : 'Simpan follow-up'}
                    </button>
                  </div>
                  {followUpError && (
                    <p role="alert" className="text-[11px] text-[var(--danger-fg)]">
                      {followUpError}
                    </p>
                  )}
                  <span role="status" className="block text-[11px] text-[var(--success-fg)]">
                    {followUpSaved ? 'Catatan follow-up tersimpan.' : ''}
                  </span>
                </form>
              ) : (
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Role Anda dapat melihat halaman ini, tetapi tidak memiliki izin mencatat
                  follow-up pelanggan.
                </p>
              )}

              {selectedFollowUps.length > 0 ? (
                <ol className="space-y-2">
                  {selectedFollowUps.map((entry) => {
                    const meta = FOLLOW_UP_OUTCOME_META[entry.outcome];
                    const overdue =
                      entry.next_follow_up_at !== null &&
                      Date.parse(entry.next_follow_up_at) < intelNow.getTime();
                    return (
                      <li
                        key={entry.id}
                        className="rounded-lg rounded-bl-none border border-[var(--border)] bg-[var(--bg)] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex rounded-md rounded-bl-none border px-1.5 py-0.5 text-[10px] font-medium ${
                              FOLLOW_UP_TONE_CLASS[meta?.tone ?? 'neutral']
                            }`}
                          >
                            {followUpOutcomeLabel(entry.outcome)}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                            {tanggalJam(entry.created_at)}
                          </span>
                        </div>
                        {entry.note && (
                          <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-[var(--text-secondary)]">
                            {entry.note}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                          <span>oleh {entry.created_by}</span>
                          {entry.next_follow_up_at && (
                            <span
                              className={`font-mono tabular-nums ${
                                overdue ? 'text-[var(--danger-fg)]' : 'text-[var(--warning-fg)]'
                              }`}
                            >
                              {overdue ? 'Lewat jadwal ' : 'Berikutnya '}
                              {tanggal(entry.next_follow_up_at)}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Belum ada catatan follow-up untuk pelanggan ini.
                </p>
              )}
            </section>

            <div className="mt-6 space-y-3">
              <h3 className="text-xs font-medium text-[var(--text-muted)]">
                Riwayat Pesanan ({selectedCustomer.history.length})
              </h3>
              <div className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                {selectedCustomer.history.map((o) => (
                  <div
                    key={o.code}
                    className="p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-[var(--text-primary)]">
                        {o.code}
                      </span>
                      <StatusBadge status={o.status} compact />
                    </div>
                    <p className="font-medium text-[var(--text-primary)]">{o.service_label}</p>
                    <div className="flex items-center justify-between text-[var(--text-muted)]">
                      <span>{tanggal(o.created_at)}</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {rupiah(o.price)} · {o.paid ? 'Lunas' : 'Belum lunas'}
                      </span>
                    </div>
                    <div className="pt-1 flex items-center gap-3">
                      <AppLink
                        href={`/lacak/${o.code}`}
                        className="text-[var(--text-secondary)] hover:underline"
                      >
                        Lacak
                      </AppLink>
                      <AppLink
                        href={`/nota/${o.code}`}
                        className="text-[var(--text-secondary)] hover:underline"
                      >
                        Nota
                      </AppLink>
                      {reorderLinkFor(o) && (
                        <AppLink
                          href={reorderLinkFor(o)!}
                          className="text-[var(--text-secondary)] hover:underline inline-flex items-center gap-1"
                        >
                          <RotateCw className="size-3" />
                          Pesan Lagi
                        </AppLink>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
