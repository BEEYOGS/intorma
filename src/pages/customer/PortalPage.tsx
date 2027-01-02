import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, Download, LogOut, MessageSquare, RotateCw, Search } from '../../components/ui/d2-icons';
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
  const [chatUnread, setChatUnread] = useState(0);

  useEffect(() => {
    if (!customer?.wa) {
      setChatUnread(0);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const result = await api.chatUnread(customer.wa);
        if (active) setChatUnread(result.total);
      } catch {
        // Badge bersifat informatif; kegagalan tidak menghalangi portal.
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [customer?.wa]);

  const loadCustomerOrders = async (wa: string) => {
    setLoadingOrders(true);
    try {
      const res = await api.customerAuth(wa);
      setCustomer(res.customer);
      setSavedCustomer(res.customer);
      setOrders(res.orders ?? []);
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
 setSavedCustomer(res.customer?.wa ? res.customer : null);
 setOrders(res.orders ?? []);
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
    if (!bootstrap.settings?.reorderEnabled) return null;
    const service = (bootstrap.services ?? []).find((entry) => entry.id === order.service_id);
    return service ? buildReorderHref(service, order) : null;
  };

  const stats = useMemo(() => {
    const unpaid = orders.filter((o) => !o.paid && o.status !== 'batal').length;
    const done = orders.filter((o) => o.status === 'selesai').length;
    const totalValue = orders.reduce((sum, o) => sum + Number(o.price ?? 0), 0);
    return { total: orders.length, unpaid, done, totalValue };
  }, [orders]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-deep)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="bg-[var(--v2-bg-base)]">
          <div className="shell py-8 md:py-12">
            {!customer ? (
              <div className="mx-auto grid max-w-5xl grid-cols-1 gap-10 lg:min-h-[calc(100dvh-var(--header-h)-6rem)] lg:grid-cols-2 lg:items-center">
                <div className="hidden lg:block">
                  <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                    <AppLink href="/" className="hover:text-[var(--v2-text-base)]">Beranda</AppLink>
                    <span aria-hidden="true">/</span>
                    <span className="text-[var(--v2-text-muted)]">Portal klien</span>
                  </nav>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.75rem]">
                    Semua pesananmu, dalam satu portal.
                  </h2>
                  <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                    Riwayat pesanan, nota PDF, status pembayaran, dan pesan ulang — tanpa perlu
                    mencari kode.
                  </p>
                  <ul className="mt-7 space-y-3">
                    {[
                      'Riwayat & status semua pesanan',
                      'Nota PDF siap unduh kapan saja',
                      'Pesan ulang spesifikasi yang pernah dipakai',
                    ].map((text, index) => (
                      <li key={text} className="flex items-center gap-3 text-[13px] text-[var(--v2-text-muted)]">
                        <span className="inline-flex h-5 items-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-1.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-8 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                    Aman · hanya nomor pemesan yang bisa membuka
                  </p>
                </div>

                <div className="w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-5 sm:p-7">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                      Akses akun
                    </p>
                    <h1 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-[var(--v2-text-base)] sm:text-2xl">
                      Masuk dengan nomor WhatsApp
                    </h1>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                      Lihat riwayat pesanan, unduh nota, dan pesan ulang layanan yang pernah dibuat.
                    </p>
                  </div>

                  <form onSubmit={handleLogin} className="mt-6 space-y-4">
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
                      <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">
                        {authError}
                      </p>
                    )}

                    <Button type="submit" loading={authLoading} className="w-full">
                      <span>Buka portal klien</span>
                      <ArrowRight className="size-4" />
                    </Button>
                  </form>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--v2-text-base)]">Aplikasi mobile &amp; desktop</p>
                      <p className="mt-0.5 text-[var(--v2-text-muted)]">
                        Pasang portal di layar utama HP atau laptop.
                      </p>
                    </div>
                    <AppLink
                      href="/download"
                      className="comfort-target oc-btn oc-btn-neutral h-9 shrink-0 px-3 text-xs"
                    >
                      <Download className="size-3.5" />
                      <span>Unduh app</span>
                    </AppLink>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6 md:space-y-8">
                {/* Portal Header */}
                <div className="flex flex-col gap-4 border-b-[0.5px] border-[var(--v2-border-muted)] pb-5 md:flex-row md:items-end md:justify-between">
                  <div>
                    <p className="font-mono text-[11px] text-[var(--v2-text-faint)]">
                      Portal klien · {customer.wa ? formatWaDisplay(customer.wa) : 'Pelanggan'}
                    </p>
                    <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)]">
                      Halo, {customer.name}
                    </h1>
                    <p className="mt-1 font-mono text-[12px] tabular-nums text-[var(--v2-text-muted)]">
                      {stats.total} pesanan · {stats.unpaid} menunggu pembayaran
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AppLink href="/chat" className="comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs">
                      <MessageSquare className="size-3.5" />
                      <span>Pesan studio</span>
                      {chatUnread > 0 && (
                        <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-[var(--v2-bg-accent)] px-1 font-mono text-[9px] font-semibold tabular-nums text-white">
                          {chatUnread > 99 ? '99+' : chatUnread}
                        </span>
                      )}
                    </AppLink>
                    <AppLink href="/notifikasi" className="comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs">
                      <Bell className="size-3.5" />
                      <span>Notifikasi</span>
                    </AppLink>
                    <AppLink href="/download" className="comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs">
                      <Download className="size-3.5" />
                      <span>Unduh app</span>
                    </AppLink>
                    <AppLink href="/order" className="comfort-target oc-btn oc-btn-primary h-9 px-3 text-xs font-semibold">
                      <span>Pesan baru</span>
                    </AppLink>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="comfort-target oc-btn oc-btn-ghost h-9 cursor-pointer px-3 text-xs"
                    >
                      <LogOut className="size-3.5" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>

                <PushNotifications context="customer" customerWa={customer.wa} compact />

                {/* KPI Grid */}
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {[
                    { label: 'Total pesanan', value: <AnimatedNumber value={stats.total} /> },
                    { label: 'Menunggu bayar', value: <AnimatedNumber value={stats.unpaid} /> },
                    { label: 'Selesai', value: <AnimatedNumber value={stats.done} /> },
                    { label: 'Total nilai', value: <AnimatedRupiah value={stats.totalValue} /> },
                  ].map((stat) => (
                    <div key={stat.label} className="card min-w-0 p-4 md:p-5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                        {stat.label}
                      </p>
                      <p className="mt-2 truncate font-mono text-xl font-semibold tabular-nums tracking-[-0.02em] text-[var(--v2-text-base)] md:text-2xl">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Filters */}
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <label htmlFor="portal-search" className="sr-only">
                      Cari pesanan
                    </label>
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--v2-text-faint)]"
                    />
                    <input
                      id="portal-search"
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari kode INT atau layanan..."
                      className="field pl-10 pr-4"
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
                  <div className="card flex flex-col items-center px-6 py-14 text-center">
                    <span className="inline-flex size-12 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]">
                      <Search aria-hidden="true" className="size-5" />
                    </span>
                    <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                      Belum ada pesanan tercatat.
                    </h2>
                    <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                      Mulai pesanan pertamamu dari katalog layanan atau formulir pemesanan.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/order')}
                      className="oc-btn oc-btn-primary mt-6 h-10 cursor-pointer px-4 text-xs font-semibold"
                    >
                      <span>Buat pesanan</span>
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards (< md) */}
                    <div className="md:hidden space-y-2.5">
                      {filteredOrders.map((o) => (
                        <article
                          key={o.code}
                          className="card space-y-3 p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <AppLink
                                href={`/lacak/${o.code}`}
                                className="font-mono text-xs font-semibold text-[var(--v2-text-accent)] hover:underline"
                              >
                                {o.code}
                              </AppLink>
                              <p className="text-[11px] text-[var(--v2-text-muted)]">{tanggal(o.created_at)}</p>
                              {o.deadline_at && o.status !== 'selesai' && o.status !== 'batal' && (
                                <p className="mt-0.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
                                  Target {tanggalJam(o.deadline_at)}
                                </p>
                              )}
                            </div>
                            <StatusBadge status={o.status} compact />
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-medium text-[var(--v2-text-base)]">
                                {o.service_label}
                              </p>
                              {(() => {
                                const progress = productionProgress(o.production_tasks);
                                if (progress.total === 0) return null;
                                return (
                                  <p
                                    className={`font-mono text-[10px] tabular-nums ${
                                      progress.complete
                                        ? 'text-[var(--v2-success-fg)]'
                                        : 'text-[var(--v2-text-muted)]'
                                    }`}
                                  >
                                    Progres {progress.done}/{progress.total} · {progress.percent}%
                                  </p>
                                );
                              })()}
                              <p className="text-[11px] text-[var(--v2-text-muted)]">
                                {o.paid ? 'Lunas' : 'Belum lunas'}
                              </p>
                            </div>
                            <p className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
                              {o.price != null ? rupiah(o.price) : '-'}
                            </p>
                          </div>

                          <div className="flex items-center justify-end gap-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-3">
                            <AppLink
                              href={`/lacak/${o.code}`}
                              className={o.paid ? 'comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs' : 'comfort-target oc-btn oc-btn-primary h-9 px-3 text-xs font-semibold'}
                            >
                              {o.paid ? 'Lacak' : 'Bayar'}
                            </AppLink>
                            {reorderLink(o) && (
                              <AppLink
                                href={reorderLink(o)!}
                                className="comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs"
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
                    <div className="card hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-[13px]">
                        <thead>
                          <tr className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                            <th className="px-4 py-3 whitespace-nowrap font-medium">Kode</th>
                            <th className="px-4 py-3 whitespace-nowrap font-medium">Layanan</th>
                            <th className="px-4 py-3 whitespace-nowrap font-medium">Status</th>
                            <th className="px-4 py-3 whitespace-nowrap text-right font-medium">Total</th>
                            <th className="px-4 py-3 whitespace-nowrap text-right font-medium">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--v2-border-muted)]">
                          {filteredOrders.map((o) => (
                            <tr key={o.code} className="transition-colors hover:bg-[var(--v2-row-hover)]">
                              <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-[var(--v2-text-base)]">
                                <AppLink href={`/lacak/${o.code}`} className="hover:text-[var(--v2-text-accent)]">
                                  {o.code}
                                </AppLink>
                                <p className="font-sans font-normal text-[11px] text-[var(--v2-text-muted)]">{tanggal(o.created_at)}</p>
                                {o.deadline_at && o.status !== 'selesai' && o.status !== 'batal' && (
                                  <p className="font-mono text-[10px] font-normal text-[var(--v2-text-faint)]">
                                    Target {tanggalJam(o.deadline_at)}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <p className="font-medium text-[var(--v2-text-base)]">{o.service_label}</p>
                                {(() => {
                                  const progress = productionProgress(o.production_tasks);
                                  if (progress.total === 0) return null;
                                  return (
                                    <p
                                      className={`font-mono text-[10px] tabular-nums ${
                                        progress.complete
                                          ? 'text-[var(--v2-success-fg)]'
                                          : 'text-[var(--v2-text-muted)]'
                                      }`}
                                    >
                                      Progres {progress.done}/{progress.total} · {progress.percent}%
                                    </p>
                                  );
                                })()}
                                <p className="text-[11px] text-[var(--v2-text-muted)]">
                                  {o.paid ? 'Lunas' : 'Belum lunas'}
                                </p>
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <StatusBadge status={o.status} compact />
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums text-[var(--v2-text-base)]">
                                {o.price != null ? rupiah(o.price) : '-'}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <AppLink
                                    href={`/lacak/${o.code}`}
                                    className="comfort-target oc-btn oc-btn-neutral h-8 px-2.5 text-[11px]"
                                  >
                                    Lacak
                                  </AppLink>
                                  {reorderLink(o) && (
                                    <AppLink
                                      href={reorderLink(o)!}
                                      className="comfort-target oc-btn oc-btn-neutral h-8 px-2.5 text-[11px]"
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
        </section>
      </main>

      <Footer />
    </div>
  );
}
