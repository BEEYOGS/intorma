import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Download, LogOut, RotateCw, Search } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { api, getSavedCustomer, setSavedCustomer } from '../../lib/api';
import { formatWaDisplay, normalizeWA, rupiah, tanggal, tanggalJam } from '../../lib/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber';
import { AnimatedRupiah } from '../../components/ui/AnimatedRupiah';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { GeistGrid, GeistSection } from '../../components/ui/GeistGrid';
import { useToast } from '../../components/ui/Toast';
import { PushNotifications } from '../../components/ui/PushNotifications';
import { buildReorderHref } from '../../lib/reorder';
import { productionProgress } from '../../lib/production';
import type { Order } from '../../lib/types';

export function PortalPage() {
  const { navigate, bootstrap } = useApp();
  const { showToast } = useToast();

  const [customer, setCustomer] = useState<{ name: string; wa: string } | null>(() =>
    getSavedCustomer(),
  );
  const [waInput, setWaInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadCustomerOrders = async (wa: string) => {
    setLoadingOrders(true);
    try {
      const res = await api.customerAuth(wa);
      setCustomer(res.customer);
      setSavedCustomer(res.customer);
      setOrders(res.orders);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal memuat portal.');
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (customer?.wa) {
      loadCustomerOrders(customer.wa);
    }
  }, []);

 const handleLogin = async (e: React.FormEvent) => {
 e.preventDefault();
 setAuthError('');
 const cleanWa = normalizeWA(waInput);
 if (!cleanWa) {
 setAuthError('Masukkan nomor WhatsApp yang dipakai saat memesan.');
 return;
 }
 setAuthLoading(true);
 try {
 const res = await api.customerAuth(cleanWa);
 setCustomer(res.customer);
 setSavedCustomer(res.customer.wa ? res.customer : null);
 setOrders(res.orders);
 if (res.notice) {
 showToast(res.notice, 'info');
 } else {
 showToast(`Selamat datang, ${res.customer.name}.`, 'success');
 }
 } catch (err) {
 setAuthError(err instanceof Error ? err.message : 'Gagal masuk ke portal.');
 } finally {
 setAuthLoading(false);
 }
 };

  const handleLogout = () => {
    setSavedCustomer(null);
    setCustomer(null);
    setOrders([]);
  };

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'unpaid' && (o.paid || o.status === 'batal')) return false;
      if (statusFilter === 'done' && o.status !== 'selesai') return false;
      if (statusFilter === 'active' && (o.status === 'selesai' || o.status === 'batal')) return false;
      if (q && !`${o.code} ${o.service_label} ${o.name}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [orders, statusFilter, query]);

  const reorderLink = (order: Order): string | null => {
    if (!bootstrap.settings.reorderEnabled) return null;
    const service = bootstrap.services.find((entry) => entry.id === order.service_id);
    return service ? buildReorderHref(service, order) : null;
  };

  const stats = useMemo(() => {
    const unpaid = orders.filter((o) => !o.paid && o.status !== 'batal').length;
    const done = orders.filter((o) => o.status === 'selesai').length;
    const totalValue = orders.reduce((sum, o) => sum + Number(o.price ?? 0), 0);
    return { total: orders.length, unpaid, done, totalValue };
  }, [orders]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1 flex flex-col">
        <GeistSection subtle className="flex-1">
          <div className="p-6 py-10 pb-24 md:p-10 md:pb-12">
            {!customer ? (
              <div className="mx-auto max-w-md rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 sm:p-8 space-y-6">
                <div>
                  <p className="font-mono text-xs text-[var(--text-muted)]">Portal Klien</p>
                  <h1 className="mt-2 font-display text-2xl font-semibold tracking-[-0.025em]">
                    Masuk dengan nomor WhatsApp.
                  </h1>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    Lihat riwayat pesanan, unduh nota, dan pesan ulang layanan yang pernah dibuat.
                  </p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <FormField
                    id="portal-wa"
                    label="Nomor WhatsApp"
                    hint="Hanya pesanan dengan nomor ini yang ditampilkan."
                  >
                    <Input
                      id="portal-wa"
                      type="tel"
                      value={waInput}
                      onChange={(e) => setWaInput(e.target.value)}
                      placeholder="081234567890"
                    />
                  </FormField>

                  {authError && (
                    <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                      {authError}
                    </p>
                  )}

                  <Button type="submit" loading={authLoading} className="w-full">
                    <span>Buka Portal Klien</span>
                    <ArrowRight className="size-4" />
                  </Button>
                </form>

                <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)]">Aplikasi Mobile &amp; Desktop</p>
                    <p className="text-[var(--text-muted)] truncate">
                      Pasang portal di layar utama HP atau laptop.
                    </p>
                  </div>
                  <AppLink
                    href="/download"
                    className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:border-[#0070f3] hover:text-[#0070f3] transition-colors"
                  >
                    <Download className="size-3.5" />
                    <span>Unduh App</span>
                  </AppLink>
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {/* Portal Header */}
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs text-[var(--text-muted)]">Portal Klien · {customer.wa ? formatWaDisplay(customer.wa) : 'Pelanggan'}</p>
                    <h1 className="mt-1 font-display text-3xl font-semibold tracking-[-0.03em]">
                      Halo, {customer.name}.
                    </h1>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AppLink
                      href="/download"
                      className="comfort-target inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[#0070f3] hover:text-[#0070f3] transition-colors"
                    >
                      <Download className="size-3.5" />
                      <span>Unduh App</span>
                    </AppLink>
                    <AppLink
                      href="/order"
                      className="comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-neutral-950 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
                    >
                      Pesan Baru
                    </AppLink>
                    <Button variant="secondary" size="sm" onClick={handleLogout}>
                      <LogOut className="size-3.5" />
                      <span>Keluar</span>
                    </Button>
                  </div>
                </div>

                <PushNotifications context="customer" customerWa={customer.wa} compact />

                {/* KPI Grid */}
                <GeistGrid colsClass="grid-cols-2 sm:grid-cols-4" className="rounded-lg overflow-hidden">
                  {[
                    { label: 'Total Pesanan', value: <AnimatedNumber value={stats.total} /> },
                    { label: 'Menunggu Bayar', value: <AnimatedNumber value={stats.unpaid} /> },
                    { label: 'Selesai', value: <AnimatedNumber value={stats.done} /> },
                    { label: 'Total Nilai', value: <AnimatedRupiah value={stats.totalValue} /> },
                  ].map((stat) => (
                    <div key={stat.label} className="bg-[var(--bg)] p-4 sm:p-5 min-w-0">
                      <p className="text-xs text-[var(--text-muted)]">{stat.label}</p>
                      <p className="mt-1 font-mono text-base sm:text-xl font-semibold tabular-nums truncate">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </GeistGrid>

                {/* Filters */}
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)]" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari kode INT atau layanan..."
                      className="pl-10"
                    />
                  </div>
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="sm:w-52"
                  >
                    <option value="all">Semua status</option>
                    <option value="active">Sedang diproses</option>
                    <option value="unpaid">Belum dibayar</option>
                    <option value="done">Selesai</option>
                  </Select>
                </div>

                {/* Order History */}
                {loadingOrders ? (
                  <LoadingSkeleton rows={4} />
                ) : filteredOrders.length === 0 ? (
                  <EmptyState
                    title="Belum ada pesanan tercatat"
                    description="Mulai pesanan pertamamu dari katalog layanan atau gunakan halaman pemesanan."
                    actionLabel="Buat Pesanan"
                    onAction={() => navigate('/order')}
                  />
                ) : (
                  <>
                    {/* Mobile Cards (< md) */}
                    <div className="md:hidden space-y-2.5">
                      {filteredOrders.map((o) => (
                        <article
                          key={o.code}
                          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <AppLink
                                href={`/lacak/${o.code}`}
                                className="font-mono text-xs font-semibold text-[#0070f3] hover:underline"
                              >
                                {o.code}
                              </AppLink>
                              <p className="text-[11px] text-[var(--text-muted)]">{tanggal(o.created_at)}</p>
                              {o.deadline_at && o.status !== 'selesai' && o.status !== 'batal' && (
                                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                  Target {tanggalJam(o.deadline_at)}
                                </p>
                              )}
                            </div>
                            <StatusBadge status={o.status} compact />
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                                {o.service_label}
                              </p>
                              {(() => {
                                const progress = productionProgress(o.production_tasks);
                                if (progress.total === 0) return null;
                                return (
                                  <p
                                    className={`font-mono text-[10px] tabular-nums ${
                                      progress.complete
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-[#0070f3] dark:text-[#3291ff]'
                                    }`}
                                  >
                                    Progres {progress.done}/{progress.total} · {progress.percent}%
                                  </p>
                                );
                              })()}
                              <p className="text-xs text-[var(--text-muted)]">
                                {o.paid ? 'Lunas' : 'Belum lunas'}
                              </p>
                            </div>
                            <p className="shrink-0 font-mono text-sm font-semibold tabular-nums">
                              {o.price != null ? rupiah(o.price) : '-'}
                            </p>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
                            <AppLink
                              href={`/lacak/${o.code}`}
                              className={`comfort-target rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                o.paid
                                  ? 'border border-[var(--border)] hover:bg-[var(--surface-hover)]'
                                  : 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200'
                              }`}
                            >
                              {o.paid ? 'Lacak' : 'Bayar'}
                            </AppLink>
                            {reorderLink(o) && (
                              <AppLink
                                href={reorderLink(o)!}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-hover)] transition-colors"
                              >
                                <RotateCw className="size-3" />
                                <span>Pesan Lagi</span>
                              </AppLink>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>

                    {/* Desktop Table (>= md) */}
                    <div className="hidden md:block overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--text-muted)]">
                            <th className="px-4 py-3 whitespace-nowrap">Kode</th>
                            <th className="px-4 py-3 whitespace-nowrap">Layanan</th>
                            <th className="px-4 py-3 whitespace-nowrap">Status</th>
                            <th className="px-4 py-3 whitespace-nowrap text-right">Total</th>
                            <th className="px-4 py-3 whitespace-nowrap text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {filteredOrders.map((o) => (
                            <tr key={o.code} className="hover:bg-[var(--surface-hover)] transition-colors">
                              <td className="px-4 py-3.5 font-mono text-xs font-semibold whitespace-nowrap">
                                <AppLink href={`/lacak/${o.code}`} className="hover:text-[#0070f3]">
                                  {o.code}
                                </AppLink>
                                <p className="font-sans font-normal text-[var(--text-muted)]">{tanggal(o.created_at)}</p>
                                {o.deadline_at && o.status !== 'selesai' && o.status !== 'batal' && (
                                  <p className="font-mono font-normal text-[10px] text-[var(--text-muted)]">
                                    Target {tanggalJam(o.deadline_at)}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <p className="font-medium">{o.service_label}</p>
                                {(() => {
                                  const progress = productionProgress(o.production_tasks);
                                  if (progress.total === 0) return null;
                                  return (
                                    <p
                                      className={`font-mono text-[10px] tabular-nums ${
                                        progress.complete
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-[#0070f3] dark:text-[#3291ff]'
                                      }`}
                                    >
                                      Progres {progress.done}/{progress.total} · {progress.percent}%
                                    </p>
                                  );
                                })()}
                                <p className="text-xs text-[var(--text-muted)]">
                                  {o.paid ? 'Lunas' : 'Belum lunas'}
                                </p>
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <StatusBadge status={o.status} compact />
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                                {o.price != null ? rupiah(o.price) : '-'}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <AppLink
                                    href={`/lacak/${o.code}`}
                                    className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--surface-hover)] transition-colors"
                                  >
                                    Lacak
                                  </AppLink>
                                  {reorderLink(o) && (
                                    <AppLink
                                      href={reorderLink(o)!}
                                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--surface-hover)] transition-colors"
                                    >
                                      <RotateCw className="size-3" />
                                      <span>Pesan Lagi</span>
                                    </AppLink>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </GeistSection>
      </main>

      <Footer />
    </div>
  );
}
