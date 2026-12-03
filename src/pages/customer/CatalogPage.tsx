import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  Copy,
  Heart,
  Search,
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
import { useToast } from '../../components/ui/Toast';
import type { Service } from '../../lib/types';

type CategoryFilter = 'all' | 'design' | 'print' | 'other' | 'favorites' | 'fast';
type BudgetFilter = 'all' | 'under100' | '100to300' | 'over300';
type SortKey = 'recommended' | 'cheapest' | 'fastest';

export function CatalogPage() {
  const { location, bootstrap, favorites, toggleFavorite, navigate } = useApp();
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
    <div className="min-h-dvh flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50">
      <Header />

      <main id="konten" className="flex-1">
        {/* Page Header */}
        <section className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-14">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="font-mono text-xs text-zinc-500">Katalog Layanan</p>
                <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                  Semua yang bisa kami kerjakan untukmu.
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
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
                  className="intorma-pill comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  <SlidersHorizontal aria-hidden="true" className="size-4" />
                  <span>Simulasi di Kalkulator</span>
                </AppLink>
              </div>
            </div>
          </div>
        </section>

        {/* Controls & Catalog Grid */}
        <section className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 sm:py-10 space-y-6">
          {/* Search + Budget + Sort */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-6 relative">
              <label htmlFor="catalog-search" className="sr-only">
                Cari layanan
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-zinc-400"
              />
              <input
                id="catalog-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari layanan (mis. spanduk, logo, kartu nama, kaos)..."
                className="intorma-pill comfort-target w-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pl-10 pr-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none"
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
                  className={`intorma-pill comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono opacity-70">{String(tab.count).padStart(2, '0')}</span>
                </button>
              );
            })}
          </div>

          <p className="font-mono text-xs text-zinc-500">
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
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((svc) => {
                const isFav = favorites.includes(svc.id);
                return (
                  <article
                    key={svc.id}
                    className="intorma-card flex flex-col justify-between border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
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
                          className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
                        >
                          <Heart
                            className={`size-3.5 ${
                              isFav ? 'fill-red-500 text-red-500' : ''
                            }`}
                          />
                        </button>
                      </div>

                      {/* Zero-pill metadata */}
                      <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500">
                        <span>
                          {svc.category === 'design'
                            ? 'Desain'
                            : svc.category === 'print'
                              ? 'Cetak'
                              : 'Konsultasi'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">± {svc.days} hari</span>
                        {svc.option_groups.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{svc.option_groups.length} grup opsi</span>
                          </>
                        )}
                      </div>

                      <h2 className="mt-1.5 font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                        {svc.name}
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {svc.blurb}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-zinc-500">Harga mulai</span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                          {priceLabel(svc)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <AppLink
                          href={`/order?layanan=${svc.id}`}
                          className="comfort-target flex-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-zinc-950 dark:bg-zinc-50 px-3 py-2 text-xs font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200"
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
                          className="comfort-target inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer"
                        >
                          {copiedId === svc.id ? (
                            <Check className="size-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="size-3.5" />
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
          <div className="intorma-card mt-10 flex flex-col gap-4 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">
                Belum menemukan layanan yang pas?
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Pilih layanan konsultasi untuk menceritakan kebutuhan custom atau proyek gabungan.
              </p>
            </div>
            <AppLink
              href="/order?layanan=lain"
              className="intorma-pill comfort-target inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <span>Ceritakan Kebutuhan</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </AppLink>
          </div>
        </section>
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
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {detailService.blurb}
            </p>

            <div className="intorma-frame grid grid-cols-2 gap-3 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-4 text-sm">
              <div>
                <p className="text-xs text-zinc-500">Tarif Dasar</p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums">
                  {priceLabel(detailService)}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Estimasi Selesai</p>
                <p className="mt-0.5 font-mono font-semibold">± {detailService.days} hari</p>
              </div>
              <div className="col-span-2 border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <p className="text-xs text-zinc-500">Catatan Harga</p>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {detailService.price_note || 'Sesuai spesifikasi.'}
                </p>
              </div>
            </div>

            {detailService.option_groups.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Spesifikasi &amp; Opsi Tersedia
                </h3>
                <div className="space-y-3">
                  {detailService.option_groups.map((group) => (
                    <div
                      key={group.code}
                      className="intorma-frame border border-zinc-200 dark:border-zinc-800 p-3.5"
                    >
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {group.label}{' '}
                        <span className="font-normal text-zinc-500">
                          ({group.select_type === 'single' ? 'Pilih satu' : 'Opsional / multi'})
                        </span>
                      </p>
                      <ul className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-900 text-xs">
                        {group.options.map((opt) => (
                          <li
                            key={opt.code}
                            className="flex items-center justify-between gap-4 py-1.5 text-zinc-600 dark:text-zinc-400"
                          >
                            <span>{opt.label}</span>
                            <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-200">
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
