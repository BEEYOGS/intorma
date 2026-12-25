import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  Copy,
  Heart,
  Search,
  ShoppingBag,
  X,
  SlidersHorizontal,
  Wallet,
} from '../../components/ui/d2-icons';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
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
import {
  catalogFilterReducer,
  parseCatalogSearch,
  resultSummary,
  serializeCatalogSearch,
  type CatalogFilterState,
} from '../../lib/catalog-filters';
import {
  clearSearchHistory,
  pushSearchHistory,
  readSearchHistory,
} from '../../lib/search-history';

type CategoryFilter = CatalogFilterState['category'];

/** Warna tinta per kategori supaya katalog tetap memiliki hierarki visual. */
const CATEGORY_TONE: Record<string, { label: string; color: string; soft: string }> = {
  design: { label: 'Desain', color: 'var(--brand-1)', soft: 'var(--brand-1-soft)' },
  print: { label: 'Cetak', color: 'var(--brand-3)', soft: 'var(--brand-3-soft)' },
  other: { label: 'Lainnya', color: 'var(--text-secondary)', soft: 'var(--brand-4-soft)' },
};

const TAB_DOT: Record<string, string> = {
  all: 'var(--gradient-brand)',
  design: 'var(--brand-1)',
  print: 'var(--brand-3)',
  fast: 'var(--brand-2)',
  favorites: 'var(--brand-4)',
  other: 'var(--brand-5)',
};
type BudgetFilter = CatalogFilterState['budget'];
type SortKey = CatalogFilterState['sort'];

export function CatalogPage() {
  const { location, bootstrap, favorites, toggleFavorite, navigate, cart, addToCart } = useApp();
  const { showToast } = useToast();
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Filter katalog hidup di satu reducer supaya state lokal, URL, dan tombol
  // back/forward tidak saling menimpa. Query string adalah sumber kebenaran
  // saat mount, jadi tautan ?q=... langsung membuka hasil yang sama.
  const [filters, dispatchFilters] = useReducer(catalogFilterReducer, location.search, parseCatalogSearch);
  const { query, category, budget, sort } = filters;

  // Dua penanda untuk memutus pantulan tulis-baca:
  // renderedSearchRef = URL terakhir yang dilaporkan router ke render ini,
  // writtenSearchRef  = URL terakhir yang ditulis halaman ini sendiri.
  const renderedSearchRef = useRef(location.search);
  if (renderedSearchRef.current !== location.search) renderedSearchRef.current = location.search;
  const writtenSearchRef = useRef(location.search);

  const patchFilters = useCallback((patch: Partial<CatalogFilterState>) => {
    dispatchFilters({ type: 'patch', patch });
  }, []);

  const commitUrl = useCallback((search: string) => {
    writtenSearchRef.current = search;
    window.history.replaceState(window.history.state, '', window.location.pathname + search + window.location.hash);
  }, []);

  // Arah 1: pengguna mengubah filter -> URL diperbarui (replaceState supaya
  // riwayat tidak membanjir saat mengetik). Nilai yang ditulis disimpan di ref
  // agar sinkronisasi Arah 2 tidak memantulkan tulisan kita sendiri.
  const nextSearch = serializeCatalogSearch(filters);
  useEffect(() => {
    if (nextSearch === writtenSearchRef.current) return;
    const timer = window.setTimeout(() => commitUrl(nextSearch), nextSearch ? 320 : 0);
    return () => window.clearTimeout(timer);
  }, [nextSearch, commitUrl]);

  // Arah 2: URL berubah di luar reducer (back/forward, tautan) -> tarik balik.
  useEffect(() => {
    if (location.search === renderedSearchRef.current) return;
    renderedSearchRef.current = location.search;
    if (location.search === writtenSearchRef.current) return;
    dispatchFilters({ type: 'sync', search: location.search });
  }, [location.search]);

  // Arah 3: jaring pengaman saat URL berubah tanpa lewat router (popstate
  // tidak selalu berjalan, mis. history.pushState dari skrip lain) — kondisi
  // disamakan lagi saat tab kembali aktif atau halaman dipulihkan dari bfcache.
  useEffect(() => {
    const reconcile = () => {
      if (window.location.pathname !== '/katalog') return;
      // Dibaca saat dipanggil, bukan dari state yang di-cache.
      const actual = window.location.search;
      if (actual === renderedSearchRef.current) return;
      renderedSearchRef.current = actual;
      if (actual === writtenSearchRef.current) return;
      dispatchFilters({ type: 'sync', search: actual });
    };
    window.addEventListener('focus', reconcile);
    window.addEventListener('pageshow', reconcile);
    document.addEventListener('visibilitychange', reconcile);
    return () => {
      window.removeEventListener('focus', reconcile);
      window.removeEventListener('pageshow', reconcile);
      document.removeEventListener('visibilitychange', reconcile);
    };
  }, []);

  // "/" fokus ke pencarian, Esc mengosongkan kata kunci.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (event.key === '/' && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const resetFilters = useCallback(() => {
    dispatchFilters({ type: 'reset' });
    searchRef.current?.focus();
  }, []);

  const [detailService, setDetailService] = useState<Service | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readSearchHistory());

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      setRecentSearches((prev) => pushSearchHistory(trimmed, prev));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [query]);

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
    // Kata kunci dicocokkan per kata (AND), sama seperti perilaku pencarian
    // katalog: "kaos hitam" harus memuat kedua kata tersebut.
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const items = services.filter((s) => {
      if (category === 'design' && s.category !== 'design') return false;
      if (category === 'print' && s.category !== 'print') return false;
      if (category === 'other' && s.category !== 'other') return false;
      if (category === 'favorites' && !favorites.includes(s.id)) return false;
      if (category === 'fast' && s.days > 3) return false;

      if (budget === 'under100' && (s.price_from <= 0 || s.price_from > 100_000)) return false;
      if (budget === '100to300' && (s.price_from < 100_000 || s.price_from > 300_000)) return false;
      if (budget === 'over300' && s.price_from <= 300_000) return false;

      if (terms.length > 0) {
        // Kategori ikut dicari supaya "cetak" / "desain" tetap masuk akal.
        const hay = `${s.name} ${s.blurb} ${s.id} ${s.price_note} ${s.category}`.toLowerCase();
        if (!terms.every((term) => hay.includes(term))) return false;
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
    const result = await copyText(url);
    if (result.ok) {
      setCopiedId(id);
      showToast('Tautan layanan disalin.', 'success');
      setTimeout(() => setCopiedId(null), 1800);
    } else {
      showToast(copyFailureMessage('tautan layanan', result), 'error');
    }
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
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="relative overflow-hidden border-b border-[var(--border)]">
          <div className="surface-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="surface-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="shell relative py-10 md:py-14">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="eyebrow">Katalog layanan</p>
                <h1 className="display-2 mt-3 text-balance">
                  Semua yang bisa <span className="text-gradient-brand">kami kerjakan.</span>
                </h1>
                <p className="lede mt-4">
                  Cari layanan desain atau cetak, bandingkan harga awal, lalu tinjau spesifikasi
                  dan opsi bahan sebelum membuat pesanan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ContextCard
                  triggerLabel="Estimasi & revisi"
                  align="end"
                  eyebrow="Standar studio"
                  title="Jadwal produksi & kuota revisi"
                  description="Setiap paket desain mencantumkan batas revisi di halaman rincian. Pesanan cetak diproses setelah file siap cetak dan konfirmasi pembayaran diterima."
                  meta={[
                    { label: 'Layanan cepat', value: '1–2 hari kerja' },
                    { label: 'Layanan paket', value: '3–7 hari kerja' },
                  ]}
                  action={{ label: 'Mulai pesan sekarang', href: '/order' }}
                />
                <AppLink href="/kalkulator" className="btn btn-outline">
                  <SlidersHorizontal aria-hidden="true" className="size-4" />
                  <span>Simulasi kalkulator</span>
                </AppLink>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[var(--bg-subtle)]">
          <div className="shell space-y-5 py-8 md:py-10">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-12">
              <div className="relative md:col-span-6">
                <label htmlFor="catalog-search" className="sr-only">
                  Cari layanan
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  ref={searchRef}
                  id="catalog-search"
                  type="search"
                  value={query}
                  onChange={(e) => patchFilters({ query: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && query) {
                      e.preventDefault();
                      patchFilters({ query: '' });
                    }
                  }}
                  placeholder="Cari layanan (mis. spanduk, logo, kartu nama, kaos)..."
                  className="field pl-10 pr-9"
                  aria-describedby="catalog-search-hint"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      patchFilters({ query: '' });
                      searchRef.current?.focus();
                    }}
                    aria-label="Hapus kata kunci pencarian"
                    className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                ) : (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[var(--text-muted)] sm:block"
                  >
                    /
                  </kbd>
                )}
                <span id="catalog-search-hint" className="sr-only">
                  Tekan garis miring untuk fokus ke kolom pencarian, Escape untuk menghapus.
                </span>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="catalog-budget" className="sr-only">
                  Filter anggaran
                </label>
                <Select
                  id="catalog-budget"
                  prefixIcon={<Wallet className="size-4" />}
                  value={budget}
                  onChange={(e) => patchFilters({ budget: e.target.value as BudgetFilter })}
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
                  onChange={(e) => patchFilters({ sort: e.target.value as SortKey })}
                >
                  <option value="recommended">Urutan rekomendasi</option>
                  <option value="cheapest">Harga awal terendah</option>
                  <option value="fastest">Estimasi tercepat</option>
                </Select>
              </div>
            </div>

            <div
              role="group"
              aria-label="Filter kategori katalog"
              className="-mx-3 flex flex-nowrap items-center gap-2 overflow-x-auto px-3 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-1"
            >
              {tabs.map((tab) => {
                const active = category === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => patchFilters({ category: tab.key })}
                    aria-pressed={active}
                    data-active={active}
                    className="chip comfort-target"
                  >
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full"
                      style={{ background: TAB_DOT[tab.key] }}
                    />
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10px] font-medium tabular-nums">
                      {String(tab.count).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>

            {query === '' && recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Riwayat cari
                </span>
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => patchFilters({ query: term })}
                    className="chip comfort-target h-8 px-2.5 text-[11px] cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    clearSearchHistory();
                    setRecentSearches([]);
                  }}
                  className="link-underline text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]"
                aria-hidden="true"
              >
                Menampilkan <span className="text-[var(--text-primary)]">{filtered.length}</span> dari{' '}
                {services.length} layanan
              </p>
              <p role="status" aria-live="polite" className="sr-only">
                {resultSummary(filtered.length, services.length, filters)}
              </p>
              {(query !== '' || category !== 'all' || budget !== 'all') && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="link-underline text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Reset filter
                </button>
              )}
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="Tidak ada layanan yang cocok"
                description="Coba ubah kata kunci pencarian, anggaran, atau reset filter kategori."
                actionLabel="Reset filter"
                onAction={resetFilters}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((svc) => {
                  const isFav = favorites.includes(svc.id);
                  const inCart = cart.some((item) => item.serviceId === svc.id);
                  const tone = CATEGORY_TONE[svc.category] ?? CATEGORY_TONE.other;
                  return (
                    <article
                      key={svc.id}
                      className="card-lift group flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] transition-colors hover:border-[var(--accent)]"
                    >
                      <div
                        className="relative border-b border-[var(--border)]"
                        style={{
                          backgroundImage:
                            'radial-gradient(110% 130% at 50% 0%, ' + tone.soft + ', transparent 72%)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setDetailService(svc)}
                          className="flex h-40 w-full items-center justify-center px-6"
                          aria-label={'Lihat detail ' + svc.name}
                        >
                          <ServiceIllustration
                            service={svc}
                            framed={false}
                            className="h-32 w-full text-[var(--text-primary)]"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(svc.id)}
                          aria-label={'Salin tautan ' + svc.name}
                          className="comfort-target absolute left-3 top-3 inline-flex size-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)]/90 text-[var(--text-secondary)] backdrop-blur transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {copiedId === svc.id ? (
                            <Check aria-hidden="true" className="size-3.5" />
                          ) : (
                            <Copy aria-hidden="true" className="size-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(svc.id)}
                          aria-label={
                            isFav
                              ? 'Hapus ' + svc.name + ' dari favorit'
                              : 'Tambah ' + svc.name + ' ke favorit'
                          }
                          aria-pressed={isFav}
                          className="comfort-target absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)]/90 text-[var(--text-secondary)] backdrop-blur transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Heart
                            aria-hidden="true"
                            className={isFav ? 'size-3.5 [&_path]:fill-current text-[var(--brand-3)]' : 'size-3.5'}
                          />
                        </button>
                      </div>

                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em]"
                            style={{ background: tone.soft, color: tone.color }}
                          >
                            <span
                              aria-hidden="true"
                              className="size-1 rounded-full"
                              style={{ background: tone.color }}
                            />
                            {tone.label}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                            ± {svc.days} hari
                          </span>
                        </div>
                        <h2 className="mt-3 font-display text-lg font-semibold tracking-[-0.02em]">
                          <button
                            type="button"
                            onClick={() => setDetailService(svc)}
                            className="text-left"
                          >
                            {svc.name}
                          </button>
                        </h2>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {svc.blurb}
                        </p>

                        <div className="mt-auto pt-5">
                          <div className="flex items-baseline justify-between gap-2 border-t border-[var(--border)] pt-4">
                            <span className="text-[11px] text-[var(--text-muted)]">Mulai dari</span>
                            <span className="font-mono text-sm font-semibold tabular-nums text-[var(--accent)]">
                              {priceLabel(svc).replace(/^Mulai\s+/, '')}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            <AppLink
                              href={'/order?layanan=' + svc.id}
                              className="btn btn-tint btn-sm flex-1"
                            >
                              <span>Pesan</span>
                              <ArrowRight aria-hidden="true" className="size-3.5" />
                            </AppLink>
                            <button
                              type="button"
                              onClick={() => {
                                addToCart(svc.id);
                                showToast(
                                  inCart
                                    ? 'Jumlah ' + svc.name + ' di keranjang ditambah.'
                                    : svc.name + ' ditambahkan ke keranjang.',
                                  'success',
                                );
                              }}
                              aria-label={
                                inCart
                                  ? 'Tambah jumlah ' + svc.name + ' di keranjang'
                                  : 'Tambah ' + svc.name + ' ke keranjang'
                              }
                              aria-pressed={inCart}
                              className={
                                inCart
                                  ? 'inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                  : 'inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                              }
                            >
                              {inCart ? (
                                <Check aria-hidden="true" className="size-3.5" />
                              ) : (
                                <ShoppingBag aria-hidden="true" className="size-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetailService(svc)}
                              aria-label={'Lihat spesifikasi ' + svc.name}
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                            >
                              <SlidersHorizontal aria-hidden="true" className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <div className="mt-2 flex flex-col gap-4 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="eyebrow">Custom</p>
                <h2 className="mt-2 font-display text-lg font-semibold tracking-[-0.02em]">
                  Belum menemukan yang pas?
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Ceritakan kebutuhan custom atau proyek gabungan, kami bantu susun estimasinya.
                </p>
              </div>
              <AppLink
                href="/order?layanan=lain"
                className="btn btn-outline shrink-0"
              >
                <span>Ceritakan kebutuhan</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>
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