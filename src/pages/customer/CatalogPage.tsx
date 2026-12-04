import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  Copy,
  Heart,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { optionPriceLabel, priceLabel } from '../../lib/pricing';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { ContextCard } from '../../components/ui/ContextCard';
import { StudioModal } from '../../components/ui/StudioModal';
import { Select } from '../../components/ui/Input';
import { GeistSection } from '../../components/ui/GeistGrid';
import { useToast } from '../../components/ui/Toast';
import type { Service } from '../../lib/types';

type CategoryFilter = 'all' | 'design' | 'print' | 'other' | 'favorites' | 'fast';
type BudgetFilter = 'all' | 'under100' | '100to300' | 'over300';
type SortKey = 'recommended' | 'cheapest' | 'fastest';

export function CatalogPage() {
  const { location, bootstrap, favorites, toggleFavorite, navigate, cart, addToCart } = useApp();
  const { showToast } = useToast();

  const initialCat = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const cat = params.get('kategori');
    if (cat === 'design' || cat === 'print' || cat === 'other') return cat;
    return 'all';
  }, [location.search]);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>(initialCat);
  const [budget, setBudget] = useState<BudgetFilter>('all');
  const [sort, setSort] = useState<SortKey>('recommended');
  const [detailService, setDetailService] = useState<Service | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const services = bootstrap.services;

  const counts = useMemo(
    () => ({
      all: services.length,
      design: services.filter((s) => s.category === 'design').length,
      print: services.filter((s) => s.category === 'print').length,
      other: services.filter((s) => s.category === 'other').length,
      favorites: services.filter((s) => favorites.includes(s.id)).length,
      fast: services.filter((s) => s.days <= 3).length,
    }),
    [services, favorites],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = services.filter((s) => {
      if (category === 'design' && s.category !== 'design') return false;
      if (category === 'print' && s.category !== 'print') return false;
      if (category === 'other' && s.category !== 'other') return false;
      if (category === 'favorites' && !favorites.includes(s.id)) return false;
      if (category === 'fast' && s.days > 3) return false;

      if (budget === 'under100' && (s.price_from <= 0 || s.price_from > 100_000)) return false;
      if (budget === '100to300' && (s.price_from < 100_000 || s.price_from > 300_000)) return false;
      if (budget === 'over300' && s.price_from <= 300_000) return false;

      if (q) {
        const hay = `${s.name} ${s.blurb} ${s.id} ${s.price_note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === 'cheapest') {
      return [...items].sort((a, b) => (a.price_from || 999_999_999) - (b.price_from || 999_999_999));
    }
    if (sort === 'fastest') {
      return [...items].sort((a, b) => a.days - b.days || a.sort - b.sort);
    }
    return [...items].sort((a, b) => a.sort - b.sort);
  }, [services, category, budget, sort, query, favorites]);

  const handleCopyLink = async (id: string) => {
    const url = `${window.location.origin}/order?layanan=${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showToast('Tautan layanan disalin.', 'success');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast('Gagal menyalin tautan.', 'error');
    }
  };

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setBudget('all');
    setSort('recommended');
  };

  const tabs: Array<{ key: CategoryFilter; label: string; count: number }> = [
    { key: 'all', label: 'Semua', count: counts.all },
    { key: 'design', label: 'Desain', count: counts.design },
    { key: 'print', label: 'Cetak & Produksi', count: counts.print },
    { key: 'fast', label: 'Siap ≤3 hari', count: counts.fast },
    { key: 'favorites', label: 'Favorit', count: counts.favorites },
    { key: 'other', label: 'Lainnya', count: counts.other },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* Page Header */}
        <GeistSection>
          <div className="px-6 py-10 sm:px-10 sm:py-12">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="font-mono text-xs text-[var(--text-muted)]">Katalog Layanan</p>
                <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                  Semua yang bisa kami kerjakan untukmu.
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                  Cari layanan desain atau cetak, bandingkan harga awal, lalu tinjau spesifikasi
                  dan opsi bahan sebelum membuat pesanan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <ContextCard
                  triggerLabel="Estimasi & revisi"
                  align="end"
                  eyebrow="Standar Studio"
                  title="Jadwal produksi & kuota revisi"
                  description="Setiap paket desain mencantumkan batas revisi di halaman rincian. Pesanan cetak diproses setelah file siap cetak dan konfirmasi pembayaran diterima."
                  meta={[
                    { label: 'Layanan cepat', value: '1–2 hari kerja' },
                    { label: 'Layanan paket', value: '3–7 hari kerja' },
                  ]}
                  action={{ label: 'Mulai Pesan Sekarang', href: '/order' }}
                />
                <AppLink
                  href="/kalkulator"
                  className="comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <SlidersHorizontal aria-hidden="true" className="size-4" />
                  <span>Simulasi di Kalkulator</span>
                </AppLink>
              </div>
            </div>
          </div>
        </GeistSection>

        {/* Controls & Catalog Grid */}
        <GeistSection subtle>
          <div className="p-6 sm:p-10 space-y-6">
            {/* Search + Budget + Sort */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-6 relative">
                <label htmlFor="catalog-search" className="sr-only">
                  Cari layanan
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)]"
                />
                <input
                  id="catalog-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari layanan (mis. spanduk, logo, kartu nama, kaos)..."
                  className="comfort-target w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-10 pr-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="catalog-budget" className="sr-only">
                  Filter anggaran
                </label>
                <Select
                  id="catalog-budget"
                  prefixIcon={<Wallet className="size-4" />}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value as BudgetFilter)}
                >
                  <option value="all">Semua anggaran</option>
                  <option value="under100">≤ Rp100.000</option>
                  <option value="100to300">Rp100.000 – Rp300.000</option>
                  <option value="over300">&gt; Rp300.000</option>
                </Select>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="catalog-sort" className="sr-only">
                  Urutkan layanan
                </label>
                <Select
                  id="catalog-sort"
                  prefixIcon={<ArrowUpDown className="size-4" />}
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                >
                  <option value="recommended">Urutan rekomendasi</option>
                  <option value="cheapest">Harga awal terendah</option>
                  <option value="fastest">Estimasi tercepat</option>
                </Select>
              </div>
            </div>

            {/* Segmented Filter Tabs */}
            <div
              role="group"
              aria-label="Filter kategori katalog"
              className="flex items-center gap-1.5 overflow-x-auto pb-1"
            >
              {tabs.map((tab) => {
                const active = category === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCategory(tab.key)}
                    aria-pressed={active}
                    className={`comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                        : 'border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono tabular-nums opacity-70">
                      {String(tab.count).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="font-mono text-xs text-[var(--text-muted)]">
              Menampilkan {filtered.length} dari {services.length} layanan
            </p>

            {/* Results */}
            {filtered.length === 0 ? (
              <EmptyState
                title="Tidak ada layanan yang cocok"
                description="Coba ubah kata kunci pencarian, anggaran, atau reset filter kategori."
                actionLabel="Reset Filter"
                onAction={resetFilters}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((svc) => {
                  const isFav = favorites.includes(svc.id);
                  const inCart = cart.some((item) => item.serviceId === svc.id);
                  return (
                    <article
                      key={svc.id}
                      className="flex flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setDetailService(svc)}
                            className="block w-full text-left cursor-pointer"
                            aria-label={`Lihat detail ${svc.name}`}
                          >
                            <ServiceIllustration service={svc} className="h-32 w-full" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(svc.id)}
                            aria-label={
                              isFav
                                ? `Hapus ${svc.name} dari favorit`
                                : `Tambah ${svc.name} ke favorit`
                            }
                            aria-pressed={isFav}
                            className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)]/90 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Heart
                              className={`size-3.5 ${
                                isFav ? 'fill-red-500 text-red-500' : ''
                              }`}
                            />
                          </button>
                        </div>

                        {/* Unboxed metadata */}
                        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>
                            {svc.category === 'design'
                              ? 'Desain'
                              : svc.category === 'print'
                                ? 'Cetak'
                                : 'Konsultasi'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">± {svc.days} hari</span>
                          {svc.option_groups.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{svc.option_groups.length} grup opsi</span>
                            </>
                          )}
                        </div>

                        <h2 className="mt-1.5 font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                          {svc.name}
                        </h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {svc.blurb}
                        </p>
                      </div>

                      <div className="mt-5 border-t border-[var(--border)] pt-4 space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-[var(--text-muted)]">Harga mulai</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                            {priceLabel(svc)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <AppLink
                            href={`/order?layanan=${svc.id}`}
                            className="comfort-target flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 dark:bg-white px-3 py-2 text-xs font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
                          >
                            <span>Pesan</span>
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </AppLink>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setDetailService(svc)}
                          >
                            Spesifikasi
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(svc.id)}
                            aria-label={`Salin tautan ${svc.name}`}
                            className="comfort-target inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                          >
                            {copiedId === svc.id ? (
                              <Check className="size-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              addToCart(svc.id);
                              showToast(
                                inCart
                                  ? `Jumlah ${svc.name} di keranjang ditambah.`
                                  : `${svc.name} ditambahkan ke keranjang.`,
                                'success',
                              );
                            }}
                            aria-label={
                              inCart
                                ? `Tambah jumlah ${svc.name} di keranjang`
                                : `Tambah ${svc.name} ke keranjang`
                            }
                            aria-pressed={inCart}
                            className={`comfort-target inline-flex size-9 shrink-0 items-center justify-center rounded-md border cursor-pointer transition-colors ${
                              inCart
                                ? 'border-[#0070f3]/50 bg-[#0070f3]/10 text-[#0070f3] dark:text-[#3291ff]'
                                : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {inCart ? (
                              <Check aria-hidden="true" className="size-3.5" />
                            ) : (
                              <ShoppingBag aria-hidden="true" className="size-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Custom brief banner */}
            <div className="flex flex-col gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold">
                  Belum menemukan layanan yang pas?
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Pilih layanan konsultasi untuk menceritakan kebutuhan custom atau proyek gabungan.
                </p>
              </div>
              <AppLink
                href="/order?layanan=lain"
                className="comfort-target inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
              >
                <span>Ceritakan Kebutuhan</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>
          </div>
        </GeistSection>
      </main>

      {/* Service Detail Modal */}
      <StudioModal
        open={Boolean(detailService)}
        onClose={() => setDetailService(null)}
        eyebrow={
          detailService
            ? `${
                detailService.category === 'design'
                  ? 'Desain'
                  : detailService.category === 'print'
                    ? 'Cetak & Produksi'
                    : 'Konsultasi'
              } · ± ${detailService.days} hari kerja`
            : undefined
        }
        title={detailService?.name ?? ''}
        footer={
          detailService ? (
            <>
              <Button variant="secondary" onClick={() => setDetailService(null)}>
                Tutup
              </Button>
              <Button
                onClick={() => {
                  const id = detailService.id;
                  setDetailService(null);
                  navigate(`/order?layanan=${id}`);
                }}
              >
                <span>Pesan Layanan Ini</span>
                <ArrowRight className="size-4" />
              </Button>
            </>
          ) : undefined
        }
      >
        {detailService && (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {detailService.blurb}
            </p>

            <div className="grid grid-cols-2 gap-3 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-4 text-sm">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Tarif Dasar</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums">
                  {priceLabel(detailService)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Estimasi Selesai</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums">± {detailService.days} hari</p>
              </div>
              <div className="col-span-2 border-t border-[var(--border)] pt-3">
                <p className="text-xs text-[var(--text-muted)]">Catatan Harga</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-primary)]">
                  {detailService.price_note || 'Sesuai spesifikasi.'}
                </p>
              </div>
            </div>

            {detailService.option_groups.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Spesifikasi &amp; Opsi Tersedia
                </h3>
                <div className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                  {detailService.option_groups.map((group) => (
                    <div key={group.code} className="p-3.5">
                      <p className="text-xs font-medium text-[var(--text-primary)]">
                        {group.label}{' '}
                        <span className="font-normal text-[var(--text-muted)]">
                          (
                          {group.select_type === 'single'
                            ? 'Pilih satu'
                            : group.select_type === 'count'
                              ? 'Jumlah'
                              : 'Opsional / multi'}
                          )
                        </span>
                      </p>
                      <ul className="mt-2 divide-y divide-[var(--border)] text-xs">
                        {group.options.map((opt) => (
                          <li
                            key={opt.code}
                            className="flex items-center justify-between gap-4 py-1.5 text-[var(--text-secondary)]"
                          >
                            <span>{opt.label}</span>
                            <span className="font-mono tabular-nums text-[var(--text-primary)]">
                              {optionPriceLabel(detailService, opt)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </StudioModal>

      <Footer />
    </div>
  );
}
