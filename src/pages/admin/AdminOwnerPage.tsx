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
      ? 'text-[var(--v2-danger-fg)]'
      : tone === 'warn'
        ? 'text-[var(--v2-warning-fg)]'
        : tone === 'ok'
          ? 'text-[var(--v2-success-fg)]'
          : 'text-[var(--v2-text-base)]';
  return (
    <div className="bg-[var(--v2-bg-layer-01)] p-4 transition-colors hover:bg-[#1e1e1e]">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
          {label}
        </p>
        <Icon className="size-3.5 text-[var(--v2-text-faint)]" />
      </div>
      <p className={cx('mt-2 font-mono text-xl font-semibold tracking-[-0.02em] tabular-nums', toneClass)}>
        {value}
      </p>
      <p className="mt-1 text-[11px] text-[var(--v2-text-muted)]">{hint}</p>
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
        if (alive) setInventory(res.items ?? []);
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
    const items: Array<{
      title: string;
      detail: string;
      href: string;
      tone: 'danger' | 'warn' | 'info';
      icon: ComponentType<{ className?: string }>;
    }> = [];
    for (const order of orders) {
      if (order.status === 'selesai' || order.status === 'batal') continue;
      if (order.workflow.design_stage === 'revisi') {
        items.push({ title: 'Revisi desain ' + order.code, detail: order.name + ' menunggu perbaikan desain', href: '/admin/studio', tone: 'danger', icon: PenTool });
      }
      if (order.qc.status === 'rework') {
        items.push({ title: 'QC rework ' + order.code, detail: order.qc.note || 'Cek alasan rework di panel QC', href: '/admin', tone: 'danger', icon: AlertTriangle });
      }
    }
    for (const order of overdue.slice(0, 4)) {
      items.push({ title: 'Lewat deadline ' + order.code, detail: order.name + ' · ' + order.service_label, href: '/admin', tone: 'warn', icon: Clock3 });
    }
    for (const item of lowStock.slice(0, 4)) {
      items.push({ title: 'Stok menipis: ' + item.name, detail: item.quantity + ' ' + item.unit + ' tersisa · minimum ' + item.minimum_quantity, href: '/admin/inventaris', tone: 'warn', icon: Boxes });
    }
    for (const order of orders.slice(0, 4)) {
      if (order.workflow.design_stage === 'verifikasi') {
        items.push({ title: 'Verifikasi desain ' + order.code, detail: order.name + ' · ' + (order.workflow.designer || 'tanpa desainer'), href: '/admin/studio', tone: 'info', icon: ClipboardList });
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
        <div className="space-y-4">
          {/* Executive Summary + Hairline KPI Grid (layered #1a1a1a on #111111) */}
          <section className="overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--v2-border-muted)] p-5">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                  Ringkasan Pemilik · Singkawang
                </p>
                <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)] sm:text-2xl">
                  {greeting(hour)}, <span className="text-[var(--v2-text-muted)]">Yogi.</span>
                </h2>
                <p className="mt-1 max-w-xl text-[13px] leading-5 text-[var(--v2-text-muted)]">
                  Omzet 30 hari, antrean produksi, verifikasi desain, QC, dan sinyal risiko dalam satu layar.
                </p>
              </div>
              <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-4 py-3 text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                  Omzet 30 hari
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tracking-[-0.03em] tabular-nums text-[var(--v2-text-base)]">
                  {rupiah(monthMetrics.revenue)}
                </p>
                <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-success-fg)]">
                  {monthMetrics.paidCount} lunas · avg {rupiah(monthMetrics.avgPrice)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-px bg-[var(--v2-border-muted)] sm:grid-cols-2 xl:grid-cols-4">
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
            <section className="overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--v2-border-muted)] px-5 py-3.5">
                <div>
                  <h2 className="text-[13px] font-semibold tracking-tight text-[var(--v2-text-base)]">
                    Fokus hari ini
                  </h2>
                  <p className="text-[11px] text-[var(--v2-text-faint)]">
                    Diurutkan dari risiko tertinggi.
                  </p>
                </div>
                <span className="oc-tag tabular-nums">{focus.length}</span>
              </div>
              {focus.length === 0 ? (
                <div className="p-8 text-center">
                  <CheckCircle2 aria-hidden="true" className="mx-auto size-5 text-[var(--v2-success-fg)]" />
                  <p className="mt-2 text-[13px] font-medium text-[var(--v2-text-base)]">Semua terkendali.</p>
                  <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">
                    Tidak ada revisi, QC rework, deadline lewat, atau stok kritis.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--v2-border-muted)]">
                  {focus.map((item) => {
                    const FocusIcon = item.icon;
                    return (
                    <li key={item.title + item.detail}>
                      <AppLink
                        href={item.href}
                        className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-[var(--v2-row-hover)]"
                      >
                        <span
                          className={cx(
                            'mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] border-[0.5px]',
                            item.tone === 'danger'
                              ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                              : item.tone === 'warn'
                                ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                                : 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]',
                          )}
                        >
                          <FocusIcon aria-hidden="true" className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-[var(--v2-text-base)]">
                            {item.title}
                          </span>
                          <span className="block truncate text-[11px] text-[var(--v2-text-muted)]">
                            {item.detail}
                          </span>
                        </span>
                        <ArrowUpRight aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-[var(--v2-text-faint)]" />
                      </AppLink>
                    </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="flex flex-col overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--v2-border-muted)] px-5 py-3.5">
                <div>
                  <h2 className="text-[13px] font-semibold tracking-tight text-[var(--v2-text-base)]">
                    Agenda nasional
                  </h2>
                  <p className="text-[11px] text-[var(--v2-text-faint)]">
                    Siapkan stok &amp; template lebih awal.
                  </p>
                </div>
                <CalendarDays aria-hidden="true" className="size-4 text-[var(--v2-text-faint)]" />
              </div>
              {events.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                  <span className="inline-flex size-9 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-faint)]">
                    <CalendarDays aria-hidden="true" className="size-4" />
                  </span>
                  <p className="mt-3 text-[12.5px] font-medium text-[var(--v2-text-base)]">
                    Belum ada kampanye dekat
                  </p>
                  <p className="mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-[var(--v2-text-faint)]">
                    Agenda 60 hari ke depan akan muncul otomatis di sini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--v2-border-muted)]">
                  {events.map((event) => (
                    <li key={event.id} className="px-5 py-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-xs font-medium text-[var(--v2-text-base)]">{event.name}</p>
                        <span className="oc-tag shrink-0 tabular-nums">H-{daysUntil(event, now)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--v2-text-muted)]">
                        {formatEventDate(event)} · {event.angle}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-auto border-t border-[var(--v2-border-muted)] px-5 py-3">
                <AppLink
                  href="/admin/kalender"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--v2-text-muted)] transition-colors hover:text-[var(--v2-text-base)]"
                >
                  <span>Buka kalender kampanye</span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </AppLink>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5">
              <div className="flex items-center gap-2 border-b border-[var(--v2-border-muted)] pb-3">
                <TrendingUp aria-hidden="true" className="size-3.5 text-[var(--v2-success-fg)]" />
                <h2 className="text-[13px] font-semibold tracking-tight text-[var(--v2-text-base)]">
                  Kesehatan studio
                </h2>
              </div>
              <dl className="mt-3 divide-y divide-[var(--v2-border-muted)] text-xs">
                <div className="flex justify-between gap-2 py-2"><dt className="text-[var(--v2-text-muted)]">Completion rate</dt><dd className="font-mono tabular-nums text-[var(--v2-text-base)]">{allMetrics.completionRate}%</dd></div>
                <div className="flex justify-between gap-2 py-2"><dt className="text-[var(--v2-text-muted)]">Pesanan selesai</dt><dd className="font-mono tabular-nums text-[var(--v2-text-base)]">{allMetrics.doneCount}</dd></div>
                <div className="flex justify-between gap-2 py-2"><dt className="text-[var(--v2-text-muted)]">Rata-rata nilai</dt><dd className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(allMetrics.avgPrice)}</dd></div>
                <div className="flex justify-between gap-2 py-2"><dt className="text-[var(--v2-text-muted)]">Desain siap</dt><dd className="font-mono tabular-nums text-[var(--v2-text-base)]">{design.siap}/{design.total}</dd></div>
                <div className="flex justify-between gap-2 py-2"><dt className="text-[var(--v2-text-muted)]">Tim lapangan</dt><dd className="font-mono tabular-nums text-[var(--v2-text-base)]">{design.fieldAktif} tugas</dd></div>
                <div className="flex justify-between gap-2 py-2"><dt className="text-[var(--v2-text-muted)]">Stok kritis</dt><dd className={cx('font-mono tabular-nums', lowStock.length > 0 ? 'text-[var(--v2-danger-fg)]' : 'text-[var(--v2-text-base)]')}>{lowStock.length} bahan</dd></div>
              </dl>
            </section>

            <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5">
              <div className="flex items-center gap-2 border-b border-[var(--v2-border-muted)] pb-3">
                <Clock3 aria-hidden="true" className="size-3.5 text-[var(--v2-text-faint)]" />
                <h2 className="text-[13px] font-semibold tracking-tight text-[var(--v2-text-base)]">
                  Aktivitas terakhir
                </h2>
              </div>
              <ul className="mt-3 divide-y divide-[var(--v2-border-muted)]">
                {(data?.audits ?? []).slice(0, 6).map((entry) => (
                  <li key={entry.id} className="py-2 text-xs">
                    <p className="truncate text-[var(--v2-text-base)]">{maskPhonesInText(entry.detail)}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
                      {entry.actor} · {tanggalJam(entry.created_at)}
                    </p>
                  </li>
                ))}
                {(data?.audits ?? []).length === 0 && (
                  <li className="py-2 text-xs text-[var(--v2-text-muted)]">Belum ada aktivitas.</li>
                )}
              </ul>
            </section>

            <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5">
              <div className="flex items-center gap-2 border-b border-[var(--v2-border-muted)] pb-3">
                <Crown aria-hidden="true" className="size-3.5 text-[var(--v2-text-base)]" />
                <h2 className="text-[13px] font-semibold tracking-tight text-[var(--v2-text-base)]">
                  Aksi cepat
                </h2>
              </div>
              <div className="mt-3 grid gap-1.5">
                <AppLink
                  href="/admin/pengaturan/control-center"
                  className="oc-btn oc-btn-primary h-9 w-full justify-between px-3 text-xs font-semibold"
                >
                  <span className="inline-flex items-center gap-2">
                    <Crown aria-hidden="true" className="size-3.5" />
                    Pusat Kebijakan &amp; UMK
                  </span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </AppLink>
                {(
                  [
                    { href: '/admin/penagihan', label: 'Piutang & Penagihan', icon: Wallet },
                    { href: '/admin/hr', label: 'HR & Payroll', icon: UsersRound },
                    { href: '/admin/aset-training', label: 'Kas, Aset & Training', icon: Boxes },
                    { href: '/admin/rules-spk', label: 'Multi-SPK & Aturan', icon: Layers3 },
                    { href: '/admin/insiden', label: 'Insiden & Masalah', icon: AlertTriangle },
                    { href: '/admin/studio', label: 'Verifikasi desain & SPK', icon: PenTool },
                    { href: '/admin', label: 'Pesanan & produksi', icon: ClipboardList },
                    { href: '/admin/pengadaan', label: 'Buat PO restock', icon: ShoppingCart },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <AppLink
                      key={item.href}
                      href={item.href}
                      className="flex min-h-9 items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs font-medium text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-row-hover)] hover:text-[var(--v2-text-base)]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon aria-hidden="true" className="size-3.5 text-[var(--v2-text-faint)]" />
                        <span>{item.label}</span>
                      </span>
                      <ArrowUpRight aria-hidden="true" className="size-3 text-[var(--v2-text-faint)]" />
                    </AppLink>
                  );
                })}
              </div>
            </section>
          </div>

          {upcoming.length > 0 && (
            <section className="rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-4">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--v2-warning-fg)]">
                <CalendarDays aria-hidden="true" className="size-4" />
                {upcoming.length} momen kampanye dalam 30 hari
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--v2-warning-fg)]">
                Siapkan stok bahan, template desain, dan jadwal konten sekarang agar tidak bentrok dengan produksi reguler.
              </p>
            </section>
          )}
        </div>
      )}
    </AdminShell>
  );
}
