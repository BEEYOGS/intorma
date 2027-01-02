import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Camera,
  Check,
  Copy,
  CreditCard,
  Heart,
  ImagePlus,
  LayoutGrid,
  Package,
  Palette,
  Printer,
  Search,
  Shapes,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sticker,
  Table2,
  Wallet,
  X,
} from '../../components/ui/d2-icons';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { optionPriceLabel, priceLabel } from '../../lib/pricing';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { ContextCard } from '../../components/ui/ContextCard';
import { StudioModal } from '../../components/ui/StudioModal';
import { Select } from '../../components/ui/Input';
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
type BudgetFilter = CatalogFilterState['budget'];
type SortKey = CatalogFilterState['sort'];
type ViewMode = 'grid' | 'table';

const CATALOG_VIEW_KEY = 'intorma-catalog-view';

/** Token kategori tetap terjaga (kontras AA diuji oleh ui-ux-hardening.test.ts). */
const CATEGORY_TONE: Record<string, { label: string; color: string }> = {
  design: { label: 'Desain', color: 'var(--v2-text-muted)' },
  print: { label: 'Cetak', color: 'var(--v2-text-muted)' },
  other: { label: 'Lainnya', color: 'var(--v2-text-muted)' },
};

function serviceIcon(svc: Service): React.ComponentType<{ className?: string }> {
  switch (svc.id) {
    case 'logo':
      return Shapes;
    case 'poster':
    case 'poster-a3':
    case 'poster-a2':
      return ImagePlus;
    case 'feed':
    case 'thumbnail':
    case 'foto-produk':
      return Camera;
    case 'kemasan':
      return Package;
    case 'kartu-nama':
    case 'id-card':
    case 'kartu-pos':
      return CreditCard;
    case 'stiker-vinyl':
    case 'stiker-label':
      return Sticker;
    case 'kaos-dtf':
      return Shirt;
    case 'spanduk-flexi':
    case 'x-banner':
      return Printer;
    default:
      if (svc.category === 'design') return Palette;
      if (svc.category === 'print') return Printer;
      return Sparkles;
  }
}

function cleanPrice(svc: Service): string {
  return priceLabel(svc).replace(/^Mulai\s+/i, '');
}

export function CatalogPage() {
  const { location, bootstrap, favorites, toggleFavorite, navigate, cart, addToCart } = useApp();
  const { showToast } = useToast();
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [filters, dispatchFilters] = useReducer(
    catalogFilterReducer,
    location.search,
    parseCatalogSearch,
  );
  const { query, category, budget, sort } = filters;

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window === 'undefined') return 'grid';
    try {
      return window.localStorage.getItem(CATALOG_VIEW_KEY) === 'table' ? 'table' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const changeView = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(CATALOG_VIEW_KEY, mode);
    } catch {}
  }, []);

  const renderedSearchRef = useRef(location.search);
  if (renderedSearchRef.current !== location.search) renderedSearchRef.current = location.search;
  const writtenSearchRef = useRef(location.search);

  const patchFilters = useCallback((patch: Partial<CatalogFilterState>) => {
    dispatchFilters({ type: 'patch', patch });
  }, []);

  const commitUrl = useCallback((search: string) => {
    writtenSearchRef.current = search;
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + search + window.location.hash,
    );
  }, []);

  const nextSearch = serializeCatalogSearch(filters);
  useEffect(() => {
    if (nextSearch === writtenSearchRef.current) return;
    const timer = window.setTimeout(() => commitUrl(nextSearch), nextSearch ? 320 : 0);
    return () => window.clearTimeout(timer);
  }, [nextSearch, commitUrl]);

  useEffect(() => {
    if (location.search === renderedSearchRef.current) return;
    renderedSearchRef.current = location.search;
    if (location.search === writtenSearchRef.current) return;
    dispatchFilters({ type: 'sync', search: location.search });
  }, [location.search]);

  useEffect(() => {
    const reconcile = () => {
      if (window.location.pathname !== '/katalog') return;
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
    { key: 'print', label: 'Cetak', count: counts.print },
    { key: 'fast', label: '≤3 hari', count: counts.fast },
    { key: 'other', label: 'Lainnya', count: counts.other },
    ...(counts.favorites > 0 || category === 'favorites'
      ? [{ key: 'favorites' as CategoryFilter, label: 'Favorit', count: counts.favorites }]
      : []),
  ];

  const hasFilters = query !== '' || category !== 'all' || budget !== 'all';

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* Compact Console Header — layanan pertama langsung terlihat di atas fold */}
        <section className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell flex flex-col gap-4 py-6 sm:flex-row sm:items-end sm:justify-between md:py-7">
            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                <AppLink href="/" className="hover:text-[var(--v2-text-base)]">
                  Beranda
                </AppLink>
                <span aria-hidden="true">/</span>
                <span className="text-[var(--v2-text-muted)]">Katalog</span>
              </nav>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.75rem]">
                Katalog layanan
              </h1>
              <p className="mt-1 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                Bandingkan tarif awal, estimasi produksi, dan opsi spesifikasi sebelum memesan.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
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
              <AppLink href="/kalkulator" className="oc-btn oc-btn-neutral h-10 px-3.5 text-xs">
                <SlidersHorizontal aria-hidden="true" className="size-3.5" />
                <span>Kalkulator</span>
              </AppLink>
            </div>
          </div>
        </section>

        <section className="shell space-y-4 py-6 pb-16 md:py-7">
          {/* Toolbar Ringkas: Search + Budget + Sort + Grid/Table */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <label htmlFor="catalog-search" className="sr-only">
                Cari layanan
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 z-10 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]"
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
                placeholder="Cari spanduk, logo, kartu nama, kaos..."
                className="oc-input h-10 pl-9 pr-9"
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
                  className="absolute right-1 top-1/2 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[var(--v2-text-faint)] sm:block"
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
                size="sm"
                prefixIcon={<Wallet className="size-3.5" />}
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
                size="sm"
                prefixIcon={<ArrowUpDown className="size-3.5" />}
                value={sort}
                onChange={(e) => patchFilters({ sort: e.target.value as SortKey })}
              >
                <option value="recommended">Rekomendasi</option>
                <option value="cheapest">Tarif terendah</option>
                <option value="fastest">Estimasi tercepat</option>
              </Select>
            </div>

            <div
              role="group"
              aria-label="Mode tampilan katalog"
              className="hidden h-10 items-center gap-0.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-0.5 md:col-span-1 md:flex"
            >
              <button
                type="button"
                onClick={() => changeView('grid')}
                aria-pressed={viewMode === 'grid'}
                aria-label="Tampilan grid"
                title="Grid"
                className={`inline-flex h-full flex-1 cursor-pointer items-center justify-center rounded-[4px] transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                    : 'text-[var(--v2-text-faint)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <LayoutGrid aria-hidden="true" className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => changeView('table')}
                aria-pressed={viewMode === 'table'}
                aria-label="Tampilan tabel"
                title="Tabel"
                className={`inline-flex h-full flex-1 cursor-pointer items-center justify-center rounded-[4px] transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                    : 'text-[var(--v2-text-faint)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <Table2 aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Segmented Category Tabs + Result Counter */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--v2-border-muted)] pb-3">
            <div
              role="group"
              aria-label="Filter kategori katalog"
              className="flex flex-wrap items-center gap-0.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-0.5"
            >
              {tabs.map((tab) => {
                const active = category === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => patchFilters({ category: tab.key })}
                    aria-pressed={active}
                    className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 text-xs transition-colors ${
                      active
                        ? 'bg-[var(--v2-bg-layer-02)] font-medium text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                        : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10px] font-medium tabular-nums text-[var(--v2-text-faint)]">
                      {String(tab.count).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <p
                className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]"
                aria-hidden="true"
              >
                <span className="text-[var(--v2-text-base)]">{filtered.length}</span> / {services.length} layanan
              </p>
              <p role="status" aria-live="polite" className="sr-only">
                {resultSummary(filtered.length, services.length, filters)}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="cursor-pointer text-xs font-medium text-[var(--v2-text-muted)] underline-offset-4 hover:text-[var(--v2-text-base)] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {query === '' && recentSearches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                Terakhir
              </span>
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => patchFilters({ query: term })}
                  className="oc-tag h-6 cursor-pointer px-2 font-sans text-[11px] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]"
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
                className="ml-1 cursor-pointer text-[11px] text-[var(--v2-text-faint)] hover:text-[var(--v2-text-base)]"
              >
                Hapus
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada layanan yang cocok"
              description="Coba ubah kata kunci pencarian, anggaran, atau reset filter kategori."
              actionLabel="Reset filter"
              onAction={resetFilters}
            />
          ) : viewMode === 'table' ? (
            <div className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
              <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)]/60 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                    <th className="px-4 py-2.5 font-medium">Layanan</th>
                    <th className="px-3 py-2.5 font-medium">Kategori</th>
                    <th className="px-3 py-2.5 font-medium">Estimasi</th>
                    <th className="px-3 py-2.5 font-medium">Opsi</th>
                    <th className="px-3 py-2.5 text-right font-medium">Tarif Awal</th>
                    <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--v2-border-muted)]">
                  {filtered.map((svc) => {
                    const isFav = favorites.includes(svc.id);
                    const inCart = cart.some((item) => item.serviceId === svc.id);
                    const tone = CATEGORY_TONE[svc.category] ?? CATEGORY_TONE.other;
                    const Icon = serviceIcon(svc);
                    return (
                      <tr
                        key={svc.id}
                        className="transition-colors hover:bg-[var(--v2-row-hover)]"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]">
                              <Icon aria-hidden="true" className="size-4" />
                            </span>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => setDetailService(svc)}
                                className="cursor-pointer text-left font-medium text-[var(--v2-text-base)] hover:underline"
                              >
                                {svc.name}
                              </button>
                              <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-[var(--v2-text-muted)]">
                                {svc.blurb}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="oc-tag uppercase">{tone.label}</span>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
                          ± {svc.days} hari
                        </td>
                        <td className="px-3 py-3 font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">
                          {svc.option_groups.length > 0 ? `${svc.option_groups.length} grup` : 'Custom'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-base)]">
                          {cleanPrice(svc)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleFavorite(svc.id)}
                              aria-label={
                                isFav
                                  ? 'Hapus ' + svc.name + ' dari favorit'
                                  : 'Tambah ' + svc.name + ' ke favorit'
                              }
                              aria-pressed={isFav}
                              className="oc-btn oc-btn-ghost oc-btn-icon"
                            >
                              <Heart
                                aria-hidden="true"
                                className={
                                  isFav
                                    ? 'size-3.5 text-[var(--v2-warning-fg)] [&_path]:fill-current'
                                    : 'size-3.5'
                                }
                              />
                            </button>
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
                              className={`oc-btn oc-btn-icon ${inCart ? 'oc-btn-neutral border-[var(--v2-border-strong)] text-[var(--v2-text-base)]' : 'oc-btn-neutral'}`}
                            >
                              {inCart ? (
                                <Check aria-hidden="true" className="size-3.5" />
                              ) : (
                                <ShoppingBag aria-hidden="true" className="size-3.5" />
                              )}
                            </button>
                            <AppLink
                              href={'/order?layanan=' + svc.id}
                              className="oc-btn oc-btn-primary text-xs"
                            >
                              <span>Pesan</span>
                            </AppLink>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((svc) => {
                const isFav = favorites.includes(svc.id);
                const inCart = cart.some((item) => item.serviceId === svc.id);
                const tone = CATEGORY_TONE[svc.category] ?? CATEGORY_TONE.other;
                const Icon = serviceIcon(svc);
                return (
                  <article
                    key={svc.id}
                    className="group flex h-full flex-col rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5 transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[#1e1e1e]"
                  >
                    {/* Header: icon chip + kategori + estimasi + favorit inline */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]">
                          <Icon aria-hidden="true" className="size-4" />
                        </span>
                        <span className="oc-tag uppercase">{tone.label}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                          ±{svc.days}h
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(svc.id)}
                          aria-label={
                            isFav
                              ? 'Hapus ' + svc.name + ' dari favorit'
                              : 'Tambah ' + svc.name + ' ke favorit'
                          }
                          aria-pressed={isFav}
                          className="relative inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-text-faint)] transition-colors before:absolute before:-inset-2 before:content-[''] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"
                        >
                          <Heart
                            aria-hidden="true"
                            className={
                              isFav
                                ? 'size-3.5 text-[var(--v2-warning-fg)] [&_path]:fill-current'
                                : 'size-3.5'
                            }
                          />
                        </button>
                      </div>
                    </div>

                    {/* Title & concise blurb */}
                    <div className="mt-4">
                      <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                        <button
                          type="button"
                          onClick={() => setDetailService(svc)}
                          className="cursor-pointer text-left transition-colors hover:text-[var(--v2-text-accent)]"
                        >
                          {svc.name}
                        </button>
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                        {svc.blurb}
                      </p>
                    </div>

                    {/* Spec hint: dua baris terpisah agar pemisah tidak pernah menggantung */}
                    <div className="mt-3 space-y-0.5 font-mono text-[11px] leading-[1.55] text-[var(--v2-text-faint)]">
                      <p className="tabular-nums">
                        {svc.option_groups.length > 0
                          ? `${svc.option_groups.length} grup opsi`
                          : 'Brief custom'}
                      </p>
                      {svc.price_note ? (
                        <p className="line-clamp-2">{svc.price_note}</p>
                      ) : null}
                    </div>

                    {/* Crisp Hairline Footer: Price + Primary CTA + Cart */}
                    <div className="mt-auto pt-4">
                      <div className="flex items-center justify-between gap-3 border-t border-[var(--v2-border-muted)] pt-3.5">
                        <span className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
                          {cleanPrice(svc)}
                        </span>
                        <div className="flex items-center gap-1.5">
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
                            className={`oc-btn oc-btn-icon h-9 w-9 ${
                              inCart
                                ? 'oc-btn-neutral border-[var(--v2-border-strong)] text-[var(--v2-text-base)]'
                                : 'oc-btn-neutral'
                            }`}
                          >
                            {inCart ? (
                              <Check aria-hidden="true" className="size-3.5" />
                            ) : (
                              <ShoppingBag aria-hidden="true" className="size-3.5" />
                            )}
                          </button>
                          <AppLink
                            href={'/order?layanan=' + svc.id}
                            className="oc-btn oc-btn-primary h-9 px-3 text-xs font-semibold"
                          >
                            <span>Pesan</span>
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </AppLink>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Custom Request Strip — clean hairline, no dashed slop */}
          <div className="flex flex-col gap-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                Custom &amp; Proyek Gabungan
              </p>
              <h2 className="mt-1 text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                Belum menemukan spesifikasi yang pas?
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--v2-text-muted)]">
                Kirim brief atau ukuran khusus, tim studio bantu hitung estimasinya.
              </p>
            </div>
            <AppLink
              href="/order?layanan=lain"
              className="oc-btn oc-btn-neutral h-10 shrink-0 px-4 text-xs font-medium"
            >
              <span>Ajukan kebutuhan custom</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </AppLink>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { href: '/paket', label: 'Paket Bundling UMKM', desc: 'Lebih hemat hingga 22% untuk toko, kafe, & event.' },
              { href: '/bandingkan-paket', label: 'Bandingkan 3 Pilihan Cetak', desc: 'Cek opsi Ekonomis, Standar, & Premium berdampingan.' },
              { href: '/alat', label: 'Hub Alat Cetak', desc: '18 kalkulator, cek DPI, ongkir, & panduan siap cetak.' },
            ].map((item) => (
              <AppLink
                key={item.href}
                href={item.href}
                className="oc-card group flex items-center justify-between gap-3 p-4 transition-colors hover:border-[var(--v2-border-strong)]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--v2-text-base)]">{item.label}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-[var(--v2-text-muted)]">{item.desc}</p>
                </div>
                <ArrowRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-[var(--v2-text-faint)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--v2-text-base)]"
                />
              </AppLink>
            ))}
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
              <Button
                variant="secondary"
                onClick={() => handleCopyLink(detailService.id)}
              >
                {copiedId === detailService.id ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                <span>{copiedId === detailService.id ? 'Disalin' : 'Salin tautan'}</span>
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
            <p className="text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
              {detailService.blurb}
            </p>

            <div className="grid grid-cols-2 gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-4 text-sm">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                  Tarif Dasar
                </p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {priceLabel(detailService)}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                  Estimasi Selesai
                </p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
                  ± {detailService.days} hari
                </p>
              </div>
              <div className="col-span-2 border-t border-[var(--v2-border-muted)] pt-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                  Catatan Harga
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--v2-text-base)]">
                  {detailService.price_note || 'Sesuai spesifikasi.'}
                </p>
              </div>
            </div>

            {detailService.option_groups.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                  Spesifikasi &amp; Opsi Tersedia
                </h3>
                <div className="divide-y divide-[var(--v2-border-muted)] rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)]/40">
                  {detailService.option_groups.map((group) => (
                    <div key={group.code} className="p-3.5">
                      <p className="text-xs font-medium text-[var(--v2-text-base)]">
                        {group.label}{' '}
                        <span className="font-normal text-[var(--v2-text-faint)]">
                          (
                          {group.select_type === 'single'
                            ? 'Pilih satu'
                            : group.select_type === 'count'
                              ? 'Jumlah'
                              : 'Opsional / multi'}
                          )
                        </span>
                      </p>
                      <ul className="mt-2 divide-y divide-[var(--v2-border-muted)] text-xs">
                        {group.options.map((opt) => (
                          <li
                            key={opt.code}
                            className="flex items-center justify-between gap-4 py-1.5 text-[var(--v2-text-muted)]"
                          >
                            <span>{opt.label}</span>
                            <span className="font-mono tabular-nums text-[var(--v2-text-base)]">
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
