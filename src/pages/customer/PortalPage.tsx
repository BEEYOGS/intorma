import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Download, LogOut, RotateCw, Search } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { api, getSavedCustomer, setSavedCustomer } from '../../lib/api';
import { normalizeWA, rupiah, tanggal } from '../../lib/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import type { Order } from '../../lib/types';

export function PortalPage() {
  const { navigate } = useApp();
  const { showToast } = useToast();

  const [customer, setCustomer] = useState<{ name: string; wa: string } | null>(() =>
    getSavedCustomer(),
  );
  const [waInput, setWaInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadCustomerOrders = async (wa: string, name?: string) => {
    setLoadingOrders(true);
    try {
      const res = await api.customerAuth(wa, name);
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
      loadCustomerOrders(customer.wa, customer.name);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!normalizeWA(waInput)) {
      setAuthError('Masukkan nomor WhatsApp yang valid (contoh: 081234567890).');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await api.customerAuth(waInput, nameInput);
      setCustomer(res.customer);
      setSavedCustomer(res.customer);
      setOrders(res.orders);
      showToast(`Selamat datang, ${res.customer.name}.`, 'success');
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
      if (q && !`${o.code} ${o.service_label}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [orders, statusFilter, query]);

  const stats = useMemo(() => {
    const unpaid = orders.filter((o) => !o.paid && o.status !== 'batal').length;
    const done = orders.filter((o) => o.status === 'selesai').length;
    const totalValue = orders.reduce((sum, o) => sum + Number(o.price ?? 0), 0);
    return { total: orders.length, unpaid, done, totalValue };
  }, [orders]);

  return (
    <div className="min-h-dvh flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50">
      <Header />

      <main id="konten" className="flex-1 mx-auto w-full max-w-[1100px] px-4 py-10 pb-24 md:py-12 md:pb-12 sm:px-6">
        {!customer ? (
          <div className="mx-auto max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 sm:p-8 space-y-6">
            <div>
              <p className="font-mono text-xs text-zinc-500">Portal Klien</p>
              <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight">
                Masuk dengan nomor WhatsApp.
              </h1>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Lihat riwayat pesanan, unduh nota, dan pesan ulang layanan yang pernah dibuat.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <FormField
                id="portal-wa"
                label="Nomor WhatsApp"
                hint="Gunakan nomor yang dipakai saat memesan (mis. 081234567890)."
                required
              >
                <Input
                  id="portal-wa"
                  type="tel"
                  value={waInput}
                  onChange={(e) => setWaInput(e.target.value)}
                  placeholder="081234567890"
                />
              </FormField>

              <FormField id="portal-name" label="Nama (opsional)">
                <Input
                  id="portal-name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Nama lengkap"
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

            <div className="intorma-frame flex items-center justify-between gap-3 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 px-3.5 py-3 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-zinc-900 dark:text-zinc-100">Aplikasi Mobile &amp; Desktop</p>
                <p className="text-zinc-500 truncate">Pasang portal di layar utama HP atau laptop.</p>
              </div>
              <AppLink
                href="/download"
                className="intorma-pill inline-flex items-center gap-1.5 shrink-0 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-1.5 font-medium hover:border-[#0070f3] hover:text-[#0070f3]"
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
                <p className="font-mono text-xs text-zinc-500">Portal Klien · +{customer.wa}</p>
                <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">
                  Halo, {customer.name}.
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <AppLink
                  href="/download"
                  className="intorma-pill comfort-target inline-flex items-center gap-1.5 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-[#0070f3] hover:text-[#0070f3]"
                >
                  <Download className="size-3.5" />
                  <span>Unduh App</span>
                </AppLink>
                <AppLink
                  href="/order"
                  className="intorma-pill comfort-target inline-flex items-center gap-2 bg-zinc-950 dark:bg-zinc-50 px-4 py-2 text-xs font-medium text-white dark:text-zinc-950"
                >
                  Pesan Baru
                </AppLink>
                <Button variant="secondary" size="sm" onClick={handleLogout}>
                  <LogOut className="size-3.5" />
                  <span>Keluar</span>
                </Button>
              </div>
            </div>

            {/* KPI Grid */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800 sm:grid-cols-4">
              {[
                { label: 'Total Pesanan', value: String(stats.total) },
                { label: 'Menunggu Bayar', value: String(stats.unpaid) },
                { label: 'Selesai', value: String(stats.done) },
                { label: 'Total Nilai', value: rupiah(stats.totalValue) },
              ].map((stat) => (
                <div key={stat.label} className="bg-white dark:bg-zinc-950 p-3.5 sm:p-5 min-w-0">
                  <p className="text-xs text-zinc-500">{stat.label}</p>
                  <p className="mt-1 font-mono text-base sm:text-xl font-semibold tabular-nums truncate">{stat.value}</p>
                </div>
              ))}
            </div>

            {/* Filters */}
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-zinc-400" />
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
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <AppLink
                            href={`/lacak/${o.code}`}
                            className="font-mono text-xs font-semibold text-[#0070f3] hover:underline"
                          >
                            {o.code}
                          </AppLink>
                          <p className="text-[11px] text-zinc-500">{tanggal(o.created_at)}</p>
                        </div>
                        <StatusBadge status={o.status} compact />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50 truncate">
                            {o.service_label}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {o.paid ? 'Lunas' : 'Belum lunas'}
                          </p>
                        </div>
                        <p className="shrink-0 font-mono text-sm font-semibold tabular-nums">
                          {o.price != null ? rupiah(o.price) : '-'}
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-900">
                        <AppLink
                          href={`/lacak/${o.code}`}
                          className="rounded-md border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          Lacak
                        </AppLink>
                        <AppLink
                          href={`/order?layanan=${o.service_id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <RotateCw className="size-3" />
                          <span>Pesan Lagi</span>
                        </AppLink>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500">
                        <th className="px-4 py-3 whitespace-nowrap">Kode</th>
                        <th className="px-4 py-3 whitespace-nowrap">Layanan</th>
                        <th className="px-4 py-3 whitespace-nowrap">Status</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">Total</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {filteredOrders.map((o) => (
                        <tr key={o.code} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                          <td className="px-4 py-3.5 font-mono text-xs font-semibold whitespace-nowrap">
                            <AppLink href={`/lacak/${o.code}`} className="hover:text-[#0070f3]">
                              {o.code}
                            </AppLink>
                            <p className="font-sans font-normal text-zinc-500">{tanggal(o.created_at)}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-medium">{o.service_label}</p>
                            <p className="text-xs text-zinc-500">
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
                                className="rounded border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                Lacak
                              </AppLink>
                              <AppLink
                                href={`/order?layanan=${o.service_id}`}
                                className="inline-flex items-center gap-1 rounded border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <RotateCw className="size-3" />
                                <span>Pesan Lagi</span>
                              </AppLink>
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
      </main>

      <Footer />
    </div>
  );
}
