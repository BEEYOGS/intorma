import { useEffect, useMemo, useState, type ComponentType } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  PenTool,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Wallet,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { api } from '../../lib/api';
import { AppLink } from '../../lib/router';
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
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
        <Icon className="size-3.5 text-[var(--text-muted)]" />
      </div>
      <p className={cx('mt-1.5 font-mono text-xl font-semibold tabular-nums', toneClass)}>{value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{hint}</p>
    </div>
  );
}

export function AdminOwnerPage() {
  const { data, loading, error, reload } = useAdminData();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .adminGetInventory()
      .then((res) => {
        if (alive) setInventory(res.items);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data]);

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
          <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]">
            <div className="border-b border-[var(--border)] bg-[radial-gradient(circle_at_top_left,rgba(0,112,243,0.10),transparent_55%)] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    <Sparkles aria-hidden="true" className="size-3.5" />
                    Owner console
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                    {greeting(hour)}, Yogi.
                  </h2>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                    Ini ringkasan studio hari ini: uang masuk, antrean produksi, desain, QC, dan sinyal yang perlu keputusan Anda.
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-right">
                  <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Omzet 30 hari</p>
                  <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums">{rupiah(monthMetrics.revenue)}</p>
                  <p className="text-[10px] text-[var(--success-fg)]">
                    {monthMetrics.paidCount} pesanan lunas · avg {rupiah(monthMetrics.avgPrice)}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid gap-2.5 p-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric label="Pesanan aktif" value={String(allMetrics.activeCount + allMetrics.waitingCount)} hint={allMetrics.waitingCount + ' menunggu · ' + allMetrics.activeCount + ' dikerjakan'} icon={ClipboardList} />
              <Metric label="Belum dibayar" value={rupiah(allMetrics.unpaidAmount)} hint={allMetrics.unpaidCount + ' invoice terbuka'} icon={Wallet} tone={allMetrics.unpaidCount > 0 ? 'warn' : 'ok'} />
              <Metric label="Cek desain" value={String(design.verifikasi)} hint={design.revisi + ' revisi · ' + design.siap + ' siap produksi'} icon={PenTool} tone={design.revisi > 0 ? 'danger' : design.verifikasi > 0 ? 'warn' : 'ok'} />
              <Metric label="QC rework" value={String(qc.rework)} hint={qc.passRate + '% pass rate · ' + qc.pending + ' belum dicek'} icon={CheckCircle2} tone={qc.rework > 0 ? 'danger' : 'ok'} />
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold">Fokus hari ini</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">Diurutkan dari yang paling berisiko.</p>
                </div>
                <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">{focus.length}</span>
              </div>
              {focus.length === 0 ? (
                <div className="p-5 text-center">
                  <CheckCircle2 aria-hidden="true" className="mx-auto size-6 text-[var(--success)]" />
                  <p className="mt-2 text-sm font-medium">Semua terkendali.</p>
                  <p className="text-xs text-[var(--text-muted)]">Tidak ada revisi, QC rework, deadline lewat, atau stok kritis.</p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {focus.map((item) => (
                    <li key={item.title + item.detail}>
                      <AppLink href={item.href} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-[var(--surface-hover)]">
                        <span className={cx('mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md', item.tone === 'danger' ? 'bg-[var(--danger)]/10 text-[var(--danger)]' : item.tone === 'warn' ? 'bg-[var(--warning)]/10 text-[var(--warning)]' : 'bg-[image:var(--gradient-brand)]/10 text-[var(--accent)] dark:text-[var(--accent)]')}>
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

            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold">Agenda nasional</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">Mulai siapkan konten lebih awal.</p>
                </div>
                <CalendarDays aria-hidden="true" className="size-4 text-[var(--text-muted)]" />
              </div>
              {events.length === 0 ? (
                <p className="p-4 text-xs text-[var(--text-muted)]">Tidak ada kampanye dalam periode persiapan.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {events.map((event) => (
                    <li key={event.id} className="px-4 py-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-xs font-medium">{event.name}</p>
                        <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">H-{daysUntil(event, now)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{formatEventDate(event)} · {event.angle}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-[var(--border)] px-4 py-2.5">
                <AppLink href="/admin/kalender" className="text-xs font-medium text-[var(--accent)] hover:underline">Buka kalender kampanye →</AppLink>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex items-center gap-2">
                <TrendingUp aria-hidden="true" className="size-4 text-[var(--success-fg)]" />
                <h2 className="text-sm font-semibold">Kesehatan studio</h2>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Completion rate</dt><dd className="font-mono">{allMetrics.completionRate}%</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Pesanan selesai</dt><dd className="font-mono">{allMetrics.doneCount}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Rata-rata nilai</dt><dd className="font-mono">{rupiah(allMetrics.avgPrice)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Desain siap</dt><dd className="font-mono">{design.siap}/{design.total}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Tim lapangan</dt><dd className="font-mono">{design.fieldAktif} tugas</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-[var(--text-muted)]">Stok kritis</dt><dd className={cx('font-mono', lowStock.length > 0 ? 'text-[var(--danger-fg)]' : '')}>{lowStock.length} bahan</dd></div>
              </dl>
            </section>

            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex items-center gap-2">
                <Clock3 aria-hidden="true" className="size-4 text-[var(--text-muted)]" />
                <h2 className="text-sm font-semibold">Aktivitas terakhir</h2>
              </div>
              <ul className="mt-3 space-y-2.5">
                {(data?.audits ?? []).slice(0, 6).map((entry) => (
                  <li key={entry.id} className="text-xs">
                    <p className="truncate text-[var(--text-secondary)]">{maskPhonesInText(entry.detail)}</p>
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">{entry.actor} · {tanggalJam(entry.created_at)}</p>
                  </li>
                ))}
                {(data?.audits ?? []).length === 0 && <li className="text-xs text-[var(--text-muted)]">Belum ada aktivitas.</li>}
              </ul>
            </section>

            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex items-center gap-2">
                <Sparkles aria-hidden="true" className="size-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold">Aksi cepat</h2>
              </div>
              <div className="mt-3 grid gap-1.5">
                <AppLink href="/admin/studio" className="flex items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><PenTool className="size-3.5" /> Verifikasi desain & SPK</AppLink>
                <AppLink href="/admin" className="flex items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><ClipboardList className="size-3.5" /> Pesanan & produksi</AppLink>
                <AppLink href="/admin/pengadaan" className="flex items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><ShoppingCart className="size-3.5" /> Buat PO restock</AppLink>
                <AppLink href="/admin/inventaris" className="flex items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><Boxes className="size-3.5" /> Cek stok bahan</AppLink>
                <AppLink href="/admin/analitik" className="flex items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--surface-hover)]"><BarChart3 className="size-3.5" /> Buka laporan</AppLink>
              </div>
            </section>
          </div>

          {upcoming.length > 0 && (
            <section className="rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/5 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--warning-fg)]">
                <CalendarDays aria-hidden="true" className="size-4" />
                {upcoming.length} momen kampanye dalam 30 hari
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--warning-fg)]/80">
                Siapkan stok bahan, template desain, dan jadwal konten sekarang agar tidak bentrok dengan produksi reguler.
              </p>
            </section>
          )}

          <p className="text-center font-mono text-[10px] text-[var(--text-muted)]">Dibangun untuk keputusan cepat, bukan laporan tebal. — Yogi</p>
        </div>
      )}
    </AdminShell>
  );
}
