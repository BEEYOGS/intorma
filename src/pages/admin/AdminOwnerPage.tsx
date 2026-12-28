import { useEffect, useMemo, useState, type ComponentType } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Crown,
  Layers3,
  PenTool,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  UsersRound,
  Wallet,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { adminFetch, api } from '../../lib/api';
import { AppLink, useApp } from '../../lib/router';
import { computeOrderMetrics, filterOrdersByRange } from '../../lib/analytics';
import { rupiah, tanggalJam } from '../../lib/format';
import { maskPhonesInText } from '../../lib/phone-mask';
import { isLowInventory } from '../../lib/inventory';
import { qcMetrics } from '../../lib/qc';
import { workflowMetrics } from '../../lib/workflow';
import {
  daysUntil,
  eventPreparationAlerts,
  formatEventDate,
  upcomingEvents,
} from '../../lib/national-events';
import type { InventoryItem } from '../../lib/types';
import { useAdminData } from './useAdminData';

const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

function greeting(hour: number): string {
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

function Metric({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
  tone?: 'default' | 'warn' | 'danger' | 'ok';
}) {
  const toneClass =
    tone === 'danger'
      ? 'text-[var(--danger-fg)]'
      : tone === 'warn'
        ? 'text-[var(--warning-fg)]'
        : tone === 'ok'
          ? 'text-[var(--success-fg)]'
          : 'text-[var(--text-primary)]';
  return (
    <div className="rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#08080b] p-4 transition-colors hover:border-white/[0.16]">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">{label}</p>
        <Icon className="size-3.5 text-[var(--text-muted)]" />
      </div>
      <p className={cx('mt-2 font-display text-2xl font-medium tracking-[-0.03em] tabular-nums', toneClass)}>{value}</p>
      <p className="mt-1 text-[11px] text-[var(--text-muted)]">{hint}</p>
    </div>
  );
}

export function AdminOwnerPage() {
  const { navigate } = useApp();
  const { data, loading, error, reload } = useAdminData();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [arOverdue, setArOverdue] = useState<number>(0);
  const [arOpenCount, setArOpenCount] = useState<number>(0);
  const [cashTotal, setCashTotal] = useState<number>(0);
  const [assetIssues, setAssetIssues] = useState<number>(0);
  const [openIncidents, setOpenIncidents] = useState<number>(0);
  const [criticalIncidents, setCriticalIncidents] = useState<number>(0);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    const onUnauth = () => navigate('/admin/login');
    api
      .adminGetInventory()
      .then((res) => {
        if (alive) setInventory(res.items);
      })
      .catch(() => {});
    adminFetch('/api/admin/ops/receivables', undefined, onUnauth)
      .then(async (r) => {
        if (!alive || !r.ok) return;
        const j = (await r.json().catch(() => null)) as { totals?: { overdueAmount?: number; count?: number } } | null;
        if (j?.totals) {
          setArOverdue(Number(j.totals.overdueAmount ?? 0));
          setArOpenCount(Number(j.totals.count ?? 0));
        }
      })
      .catch(() => {});
    adminFetch('/api/admin/ops-ext', undefined, onUnauth)
      .then(async (r) => {
        if (!alive || !r.ok) return;
        const j = (await r.json().catch(() => null)) as {
          accountBalances?: Array<{ currentBalance?: number }>;
          assets?: Array<{ status?: string }>;
        } | null;
        if (j) {
          setCashTotal((j.accountBalances ?? []).reduce((acc, a) => acc + Number(a.currentBalance ?? 0), 0));
          setAssetIssues((j.assets ?? []).filter((a) => a.status === 'maintenance' || a.status === 'broken').length);
        }
      })
      .catch(() => {});
    adminFetch('/api/admin/ops/incidents', undefined, onUnauth)
      .then(async (r) => {
        if (!alive || !r.ok) return;
        const j = (await r.json().catch(() => null)) as { incidents?: Array<{ status?: string; severity?: string }> } | null;
        const active = (j?.incidents ?? []).filter((i) => i.status !== 'resolved' && i.status !== 'closed');
        setOpenIncidents(active.length);
        setCriticalIncidents(active.filter((i) => i.severity === 'P0' || i.severity === 'P1').length);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data, navigate]);

  const orders = data?.orders ?? [];
  const monthOrders = useMemo(() => filterOrdersByRange(orders, '30', now), [orders, now]);
  const monthMetrics = useMemo(() => computeOrderMetrics(monthOrders), [monthOrders]);
  const allMetrics = useMemo(() => computeOrderMetrics(orders), [orders]);
  const design = useMemo(() => workflowMetrics(orders, now.getTime()), [orders, now]);
  const qc = useMemo(() => qcMetrics(orders), [orders]);
  const lowStock = useMemo(() => inventory.filter(isLowInventory), [inventory]);
  const events = useMemo(() => upcomingEvents(now, 60).slice(0, 4), [now]);
  const upcoming = useMemo(() => {
    return eventPreparationAlerts(now).filter((event) => daysUntil(event, now) <= 30);
  }, [now]);

  const overdue = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.status !== 'selesai' &&
          order.status !== 'batal' &&
          order.deadline_at &&
          new Date(order.deadline_at).getTime() < now.getTime(),
      ),
    [orders, now],
  );

  const focus = useMemo(() => {
    const items: Array<{ title: string; detail: string; href: string; tone: 'danger' | 'warn' | 'info' }> = [];
    for (const order of orders) {
      if (order.status === 'selesai' || order.status === 'batal') continue;
      if (order.workflow.design_stage === 'revisi') {
        items.push({ title: 'Revisi desain ' + order.code, detail: order.name + ' menunggu perbaikan desain', href: '/admin/studio', tone: 'danger' });
      }
      if (order.qc.status === 'rework') {
        items.push({ title: 'QC rework ' + order.code, detail: order.qc.note || 'Cek alasan rework di panel QC', href: '/admin', tone: 'danger' });
      }
    }
    for (const order of overdue.slice(0, 4)) {
      items.push({ title: 'Lewat deadline ' + order.code, detail: order.name + ' · ' + order.service_label, href: '/admin', tone: 'warn' });
    }
    for (const item of lowStock.slice(0, 4)) {
      items.push({ title: 'Stok menipis: ' + item.name, detail: item.quantity + ' ' + item.unit + ' tersisa · minimum ' + item.minimum_quantity, href: '/admin/inventaris', tone: 'warn' });
    }
    for (const order of orders.slice(0, 4)) {
      if (order.workflow.design_stage === 'verifikasi') {
        items.push({ title: 'Verifikasi desain ' + order.code, detail: order.name + ' · ' + (order.workflow.designer || 'tanpa desainer'), href: '/admin/studio', tone: 'info' });
      }
    }
    return items.slice(0, 7);
  }, [orders, overdue, lowStock]);

  const hour = now.getHours();

  return (
    <AdminShell
      active="owner"
      title="Ruang Pemilik"
      actions={
        <Button variant="secondary" size="sm" onClick={() => void reload()} loading={loading}>
          <RefreshCw aria-hidden="true" className="size-3.5" />
          Segarkan
        </Button>
      }
    >
      {loading && !data ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState title="Gagal memuat ruang pemilik" description={error} onRetry={() => void reload()} />
      ) : (
        <div className="space-y-5">
          {/* Executive Hero Band (Geist × Nyx × in.torma rounded-bl-none) */}
          <section className="relative overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/80 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top_left,rgba(249,115,22,0.10),transparent_65%)]"
            />
            <div className="relative border-b border-[var(--border)] dark:border-white/[0.08] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--text-muted)]">
                    <span className="size-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                    Ringkasan Pemilik · Singkawang
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-medium tracking-[-0.04em] sm:text-4xl">
                    {greeting(hour)}, <span className="text-[var(--text-muted)]">Yogi.</span>
                  </h2>
                  <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                    Pantau omzet 30 hari, antrean produksi, verifikasi desain, QC, dan sinyal kritis dalam satu layar.
                  </p>
                </div>
                <div className="rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.1] bg-[var(--bg-subtle)] dark:bg-[#050506] px-4 py-3 text-right">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">Omzet 30 hari</p>
                  <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">{rupiah(monthMetrics.revenue)}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-[var(--success-fg)]">
                    {monthMetrics.paidCount} lunas · avg {rupiah(monthMetrics.avgPrice)}
                  </p>
                </div>
              </div>
            </div>
            <div className="relative grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
              <Metric label="Pesanan aktif" value={String(allMetrics.activeCount + allMetrics.waitingCount)} hint={allMetrics.waitingCount + ' menunggu · ' + allMetrics.activeCount + ' dikerjakan'} icon={ClipboardList} />
              <Metric label="Belum dibayar" value={rupiah(allMetrics.unpaidAmount)} hint={allMetrics.unpaidCount + ' invoice terbuka'} icon={Wallet} tone={allMetrics.unpaidCount > 0 ? 'warn' : 'ok'} />
              <Metric label="Cek desain" value={String(design.verifikasi)} hint={design.revisi + ' revisi · ' + design.siap + ' siap produksi'} icon={PenTool} tone={design.revisi > 0 ? 'danger' : design.verifikasi > 0 ? 'warn' : 'ok'} />
              <Metric label="QC rework" value={String(qc.rework)} hint={qc.passRate + '% pass rate · ' + qc.pending + ' belum dicek'} icon={CheckCircle2} tone={qc.rework > 0 ? 'danger' : 'ok'} />
              <Metric label="Piutang lewat tempo" value={rupiah(arOverdue)} hint={arOpenCount + ' tagihan dipantau'} icon={Wallet} tone={arOverdue > 0 ? 'danger' : 'ok'} />
              <Metric label="Saldo kas & bank" value={rupiah(cashTotal)} hint="Akumulasi akun kas aktif" icon={TrendingUp} tone="default" />
              <Metric label="Insiden terbuka" value={String(openIncidents)} hint={criticalIncidents + ' prioritas P0/P1'} icon={AlertTriangle} tone={criticalIncidents > 0 ? 'danger' : openIncidents > 0 ? 'warn' : 'ok'} />
              <Metric label="Stok & mesin" value={String(lowStock.length + assetIssues)} hint={lowStock.length + ' stok menipis · ' + assetIssues + ' mesin perawatan'} icon={Boxes} tone={assetIssues > 0 ? 'danger' : lowStock.length > 0 ? 'warn' : 'ok'} />
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section className="overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] dark:border-white/[0.08] px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold tracking-tight">Fokus hari ini</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">Diurutkan dari yang paling berisiko.</p>
                </div>
                <span className="rounded-md rounded-bl-none border border-[var(--border)] dark:border-white/[0.1] bg-[var(--bg-subtle)] dark:bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">{focus.length}</span>
              </div>
              {focus.length === 0 ? (
                <div className="p-6 text-center">
                  <CheckCircle2 aria-hidden="true" className="mx-auto size-6 text-[var(--success)]" />
                  <p className="mt-2 text-sm font-medium">Semua terkendali.</p>
                  <p className="text-xs text-[var(--text-muted)]">Tidak ada revisi, QC rework, deadline lewat, atau stok kritis.</p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border)] dark:divide-white/[0.06]">
                  {focus.map((item) => (
                    <li key={item.title + item.detail}>
                      <AppLink href={item.href} className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-[var(--surface-hover)]">
                        <span className={cx('mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md rounded-bl-none', item.tone === 'danger' ? 'bg-[var(--danger)]/15 text-[var(--danger-fg)]' : item.tone === 'warn' ? 'bg-[var(--warning)]/15 text-[var(--warning-fg)]' : 'bg-[var(--info)]/15 text-[var(--info-fg)]')}>
                          <AlertTriangle aria-hidden="true" className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{item.title}</span>
                          <span className="block truncate text-[11px] text-[var(--text-muted)]">{item.detail}</span>
                        </span>
                        <ArrowUpRight aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-[var(--text-muted)]" />
                      </AppLink>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] dark:border-white/[0.08] px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold tracking-tight">Agenda nasional</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">Siapkan stok &amp; template lebih awal.</p>
                </div>
                <CalendarDays aria-hidden="true" className="size-4 text-[var(--text-muted)]" />
              </div>
              {events.length === 0 ? (
                <p className="p-5 text-xs text-[var(--text-muted)]">Tidak ada kampanye dalam periode persiapan.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)] dark:divide-white/[0.06]">
                  {events.map((event) => (
                    <li key={event.id} className="px-5 py-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-xs font-medium">{event.name}</p>
                        <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">H-{daysUntil(event, now)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{formatEventDate(event)} · {event.angle}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-[var(--border)] dark:border-white/[0.08] px-5 py-3">
                <AppLink href="/admin/kalender" className="text-xs font-medium text-[var(--accent)] hover:underline">Buka kalender kampanye →</AppLink>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-5">
              <div className="flex items-center gap-2">
                <TrendingUp aria-hidden="true" className="size-4 text-[var(--success-fg)]" />
                <h2 className="text-sm font-semibold tracking-tight">Kesehatan studio</h2>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Completion rate</dt><dd className="font-mono tabular-nums">{allMetrics.completionRate}%</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Pesanan selesai</dt><dd className="font-mono tabular-nums">{allMetrics.doneCount}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Rata-rata nilai</dt><dd className="font-mono tabular-nums">{rupiah(allMetrics.avgPrice)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Desain siap</dt><dd className="font-mono tabular-nums">{design.siap}/{design.total}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Tim lapangan</dt><dd className="font-mono tabular-nums">{design.fieldAktif} tugas</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Stok kritis</dt><dd className={cx('font-mono tabular-nums', lowStock.length > 0 ? 'text-[var(--danger-fg)]' : '')}>{lowStock.length} bahan</dd></div>
              </dl>
            </section>

            <section className="rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-5">
              <div className="flex items-center gap-2">
                <Clock3 aria-hidden="true" className="size-4 text-[var(--text-muted)]" />
                <h2 className="text-sm font-semibold tracking-tight">Aktivitas terakhir</h2>
              </div>
              <ul className="mt-4 space-y-2.5">
                {(data?.audits ?? []).slice(0, 6).map((entry) => (
                  <li key={entry.id} className="text-xs">
                    <p className="truncate text-[var(--text-secondary)]">{maskPhonesInText(entry.detail)}</p>
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">{entry.actor} · {tanggalJam(entry.created_at)}</p>
                  </li>
                ))}
                {(data?.audits ?? []).length === 0 && <li className="text-xs text-[var(--text-muted)]">Belum ada aktivitas.</li>}
              </ul>
            </section>

            <section className="rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-[#0a0a0d] p-5">
              <div className="flex items-center gap-2">
                <Crown aria-hidden="true" className="size-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold tracking-tight">Aksi cepat</h2>
              </div>
              <div className="mt-4 grid gap-1.5">
                <AppLink href="/admin/pengaturan/control-center" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]"><Crown className="size-3.5" /> Pusat Kebijakan &amp; UMK</AppLink>
                <AppLink href="/admin/penagihan" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><Wallet className="size-3.5 text-[var(--accent)]" /> Piutang &amp; Penagihan</AppLink>
                <AppLink href="/admin/hr" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><UsersRound className="size-3.5" /> HR &amp; Payroll</AppLink>
                <AppLink href="/admin/aset-training" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><Boxes className="size-3.5" /> Kas, Aset &amp; Training</AppLink>
                <AppLink href="/admin/rules-spk" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><Layers3 className="size-3.5" /> Multi-SPK &amp; Aturan</AppLink>
                <AppLink href="/admin/insiden" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><AlertTriangle className="size-3.5" /> Insiden &amp; Masalah</AppLink>
                <AppLink href="/admin/studio" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><PenTool className="size-3.5" /> Verifikasi desain &amp; SPK</AppLink>
                <AppLink href="/admin" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><ClipboardList className="size-3.5" /> Pesanan &amp; produksi</AppLink>
                <AppLink href="/admin/pengadaan" className="flex items-center gap-2 rounded-lg rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><ShoppingCart className="size-3.5" /> Buat PO restock</AppLink>
              </div>
            </section>
          </div>

          {upcoming.length > 0 && (
            <section className="rounded-2xl rounded-bl-none border border-[var(--warning)]/45 bg-[var(--warning)]/10 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--warning-fg)]">
                <CalendarDays aria-hidden="true" className="size-4 text-[var(--warning)]" />
                {upcoming.length} momen kampanye dalam 30 hari
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--warning-fg)]/85">
                Siapkan stok bahan, template desain, dan jadwal konten sekarang agar tidak bentrok dengan produksi reguler.
              </p>
            </section>
          )}
        </div>
      )}
    </AdminShell>
  );
}
