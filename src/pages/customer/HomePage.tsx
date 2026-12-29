import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Check,
  PackageSearch,
  Palette,
  Printer,
  Search,
  Sparkles,
  Star,
  Truck,
  Wallet,
} from '../../components/ui/d2-icons';
import { AppLink, useApp } from '../../lib/router';
import { readStringList, STORAGE_KEYS } from '../../lib/local-store';
import { priceLabel } from '../../lib/pricing';
import { FAQS } from '../../lib/catalog-data';
import { formatWaDisplay, waHref } from '../../lib/format';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { BundleShowcase } from '../../components/ui/BundleShowcase';
import { StackedActionCard } from '../../components/ui/StackedActionCard';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
const BcaBankCard = lazy(() =>
  import('../../components/ui/BcaBankCard').then((m) => ({ default: m.BcaBankCard })),
);
import { Marquee } from '../../components/ui/magic/marquee';
import { NumberTicker } from '../../components/ui/magic/number-ticker';
import { MagicCard } from '../../components/ui/magic/magic-card';
import { BlurFade } from '../../components/ui/magic/blur-fade';
import { GlowCard } from '../../components/ui/nyx/glow-card';
import { isiBintang } from '../../lib/star-rating';
import { ShiningCard } from '../../components/ui/nyx/shining-card';
import { GrainyBackground } from '../../components/ui/nyx/grainy-background';
import type { ServiceCategory } from '../../lib/types';

const HERO_SHOWCASE_IDS = ['logo', 'spanduk-flexi', 'kaos-dtf'];

const HERO_TAB_LABELS: Record<string, string> = {
  logo: 'Logo',
  'spanduk-flexi': 'Spanduk',
  'kaos-dtf': 'Kaos DTF',
};

const CATEGORY_STYLE: Record<
  ServiceCategory,
  { label: string; color: string; soft: string; icon: React.ComponentType<{ className?: string }> }
> = {
  design: { label: 'Desain', color: 'var(--brand-1)', soft: 'var(--brand-1-soft)', icon: Palette },
  print: { label: 'Cetak', color: 'var(--brand-3)', soft: 'var(--brand-3-soft)', icon: Printer },
  other: { label: 'Lainnya', color: 'var(--text-secondary)', soft: 'var(--brand-4-soft)', icon: Sparkles },
};

const REASONS = [
  {
    title: 'Harga terbuka sejak awal',
    desc: 'Total dihitung dari spesifikasi yang kamu pilih. Tidak ada biaya kejutan di tengah jalan.',
    color: 'var(--brand-1)',
    soft: 'var(--brand-1-soft)',
    icon: Wallet,
  },
  {
    title: 'Satu kode untuk semuanya',
    desc: 'Simpan kode pesanan untuk melihat status, rincian biaya, dan nota dalam satu halaman.',
    color: 'var(--brand-2)',
    soft: 'var(--brand-2-soft)',
    icon: Sparkles,
  },
  {
    title: 'Desain dan cetak menyatu',
    desc: 'Butuh logo sekaligus spanduk? Keduanya dikerjakan dalam alur yang sama dan konsisten.',
    color: 'var(--brand-3)',
    soft: 'var(--brand-3-soft)',
    icon: Palette,
  },
  {
    title: 'Komunikasi langsung',
    desc: 'Diskusikan revisi atau kebutuhan khusus langsung dengan tim melalui WhatsApp.',
    color: 'var(--brand-5)',
    soft: 'var(--brand-5-soft)',
    icon: Check,
  },
];

const QUICK_ACTIONS = [
  {
    href: '/order',
    label: 'Buat pesanan',
    hint: 'Pilih layanan & spesifikasi',
    icon: PackageSearch,
    color: 'var(--brand-1)',
    soft: 'var(--brand-1-soft)',
  },
  {
    href: '/kalkulator',
    label: 'Hitung cetak',
    hint: 'Estimasi per m² dan lembar',
    icon: Calculator,
    color: 'var(--brand-3)',
    soft: 'var(--brand-3-soft)',
  },
  {
    href: '/lacak',
    label: 'Lacak pesanan',
    hint: 'Status produksi & bayar',
    icon: Truck,
    color: 'var(--brand-2)',
    soft: 'var(--brand-2-soft)',
  },
  {
    href: '/katalog',
    label: 'Lihat katalog',
    hint: 'Semua layanan & harga',
    icon: Search,
    color: 'var(--brand-5)',
    soft: 'var(--brand-5-soft)',
  },
] as const;

/**
 * Bintang rating kuning dengan dukungan SETENGAH bintang.
 *
 * Nilai dibulatkan ke kelipatan 0,5 terdekat (4,5 = 4 penuh + 1 setengah).
 * Setengah digambar dengan menumpuk bintang kosong dan bintang terisi di
 * dalam lapisan `overflow-hidden` selebar 50% — tetap vektor, tanpa gambar.
 */
function Stars({ value, className = 'size-3.5' }: { value: number; className?: string }) {
  const isi = isiBintang(value);
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={value.toFixed(1) + ' dari 5'}>
      {isi.map((level, index) => (
        <span key={index} aria-hidden="true" className="relative inline-flex shrink-0">
          <Star className={className + ' text-[var(--border-strong)]'} />
          {level > 0 && (
            <span
              className="absolute inset-y-0 left-0 overflow-hidden"
              style={{ width: level === 0.5 ? '50%' : '100%' }}
            >
              <Star className={className + ' [&_path]:fill-[var(--star)] text-[var(--star)]'} />
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

export function HomePage() {
  const { bootstrap, navigate } = useApp();
  const { services, settings, reviews } = bootstrap;
  const [heroIdx, setHeroIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [search, setSearch] = useState('');
  const recentOrders = useMemo(() => readStringList(STORAGE_KEYS.recentOrders).slice(0, 3), []);

  const showcaseServices = useMemo(
    () =>
      HERO_SHOWCASE_IDS.flatMap((id) => {
        const service = services.find((entry) => entry.id === id);
        return service ? [service] : [];
      }),
    [services],
  );
  const activeHeroService = showcaseServices[heroIdx] ?? services[0];
  const activeCategory = activeHeroService
    ? CATEGORY_STYLE[activeHeroService.category]
    : CATEGORY_STYLE.design;
  const featuredServices = services.slice(0, 6);
  const approvedReviews = reviews.filter((review) => review.approved);
  const rating = approvedReviews.length
    ? approvedReviews.reduce((sum, review) => sum + review.rating, 0) / approvedReviews.length
    : 5;
  const minDays = services.length ? Math.min(...services.map((service) => service.days)) : 0;
  const categories = Array.from(new Set(services.map((service) => service.category)));

  const stats = [
    { label: 'Layanan aktif', value: services.length, decimals: 0, suffix: '' },
    { label: 'Waktu tercepat', value: minDays, decimals: 0, suffix: ' hari' },
    { label: 'Ulasan klien', value: approvedReviews.length, decimals: 0, suffix: '' },
    { label: 'Rating rata-rata', value: rating, decimals: 1, suffix: ' / 5' },
  ];

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const q = search.trim();
    navigate(q ? '/katalog?q=' + encodeURIComponent(q) : '/katalog');
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* ---------------- Hero ---------------- */}
        <section className="relative isolate overflow-hidden border-b border-[var(--border)] bg-[var(--bg)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-40 "
            style={{
              backgroundImage:
                'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
              maskImage: 'linear-gradient(to bottom, black, transparent 72%)',
            }}
          />
          <div className="shell relative py-6 sm:py-12 lg:py-16">
            <div className="grid items-center gap-6 sm:gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="flex flex-col items-start lg:col-span-6">
                <p className="inline-flex items-center gap-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--text-secondary)] sm:text-[11px]">
                  <span aria-hidden="true" className="size-2 rounded-full bg-[var(--success)]" />
                  Studio desain &amp; cetak · Singkawang
                </p>

                <h1 className="mt-3 max-w-[12ch] font-display text-[clamp(2.6rem,11vw,3rem)] font-semibold leading-[0.92] tracking-[-0.07em] text-balance sm:mt-6 sm:text-[clamp(3.35rem,8vw,6rem)] sm:leading-[0.92]">
                  Ide kamu,<br />
                  dibikin{' '}
                  <span className="relative inline-block whitespace-nowrap">
                    kelihatan<span aria-hidden="true">.</span>
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1 left-0 h-[5px] w-full bg-[image:var(--gradient-brand)]"
                    />
                  </span>
                </h1>

                <p className="mt-4 max-w-lg text-sm leading-6 text-[var(--text-secondary)] sm:mt-6 sm:text-base sm:leading-7">
                  Dari desain sampai cetak, spesifikasi dan harga selalu jelas. Mulai dari satu
                  pencarian atau langsung pilih layanan.
                </p>

                {/* Pencarian cepat: meneruskan kata kunci ke katalog lewat ?q= */}
                <form
                  role="search"
                  onSubmit={submitSearch}
                  className="mt-5 flex w-full max-w-lg items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-1.5 shadow-[var(--v2-elevation-input)] transition-colors focus-within:border-[var(--accent)] sm:mt-7"
                >
                  <Search aria-hidden="true" className="ml-2.5 size-4 shrink-0 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Mau bikin apa? spanduk, logo, kaos…"
                    aria-label="Cari layanan"
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] placeholder:text-[var(--text-muted)]"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-90"
                  >
                    Cari
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-6">
                  <AppLink
                    href="/order"
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--v2-bg-button-neutral)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--v2-bg-button-neutral-hover)]"
                  >
                    Mulai pesan
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </AppLink>
                  <AppLink
                    href="/katalog"
                    className="link-underline inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    Lihat katalog
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </AppLink>
                </div>

                <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-[var(--text-muted)] sm:mt-7">
                  {['Harga terbuka', 'Garansi revisi', 'File aman'].map((item) => (
                    <li key={item} className="inline-flex items-center gap-1.5">
                      <Check aria-hidden="true" className="size-3 text-[var(--success)]" strokeWidth={3} />
                      {item}
                    </li>
                  ))}
                </ul>

                {recentOrders.length > 0 && (
                  <div className="mt-4 flex w-full max-w-lg flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      Pesanan terakhir
                    </span>
                    <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:pb-0">
                      {recentOrders.map((code) => (
                        <AppLink
                          key={code}
                          href={'/lacak/' + encodeURIComponent(code)}
                          className="chip comfort-target shrink-0 font-mono text-[11px]"
                        >
                          {code}
                        </AppLink>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6">
                {activeHeroService && (
                  <BlurFade delay={0.06}>
                    <article className="relative isolate overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--v2-elevation-raised)]">
                      {/* Signature Nyx top spotlight beam */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_70%)]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-[0.06]"
                        style={{
                          backgroundImage:
                            'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
                          backgroundSize: '36px 36px',
                          maskImage: 'radial-gradient(ellipse at 50% 35%, black 15%, transparent 78%)',
                        }}
                      />

                      <div className="relative flex flex-col justify-between p-5 sm:p-7">
                        {/* Top Bar + Interactive Service Switcher Tabs */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                          <div className="flex items-center gap-2">
                            <span className="size-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                              Layanan unggulan
                            </p>
                          </div>

                          <div
                            role="tablist"
                            aria-label="Pilih pratinjau layanan"
                            className="flex flex-wrap items-center gap-1.5"
                          >
                            {showcaseServices.map((service, index) => {
                              const active = index === heroIdx;
                              const label = HERO_TAB_LABELS[service.id] ?? service.name.split(' ')[0];
                              return (
                                <button
                                  key={service.id}
                                  type="button"
                                  role="tab"
                                  aria-label={'Pratinjau ' + label}
                                  aria-selected={active}
                                  onClick={() => setHeroIdx(index)}
                                  className={`min-h-8 cursor-pointer rounded-md border px-2.5 font-mono text-[10px] font-medium transition-colors ${
                                    active
                                      ? 'border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--text-primary)]'
                                      : 'border-[var(--border)] bg-[var(--v2-bg-button-neutral)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  0{index + 1} · {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Clear Service Info (No confusing abstract box!) */}
                        <div className="py-6 sm:py-8">
                          <div className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--v2-bg-button-neutral)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                            <activeCategory.icon aria-hidden="true" className="size-3.5 text-[var(--accent)]" />
                            <span>{activeCategory.label}</span>
                            <span className="text-[var(--text-muted)]">·</span>
                            <span className="text-[var(--text-muted)]">± {activeHeroService.days} hari</span>
                          </div>

                          <h2 className="mt-4 font-display text-2xl font-medium tracking-[-0.035em] text-[var(--text-primary)] sm:text-[2rem] sm:leading-tight">
                            {activeHeroService.name}
                          </h2>
                          <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
                            {activeHeroService.blurb || 'Desain rapi, spesifikasi transparan, dan file produksi siap cetak di studio Singkawang.'}
                          </p>

                          {/* 3-Column Hairline Spec Grid */}
                          <div className="mt-6 grid grid-cols-3 divide-x divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--v2-bg-button-neutral)]">
                            <div className="p-3 sm:p-4">
                              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                                Harga mulai
                              </p>
                              <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
                                {priceLabel(activeHeroService).replace(/^Mulai\s+/i, '')}
                              </p>
                            </div>
                            <div className="p-3 sm:p-4">
                              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                                Estimasi
                              </p>
                              <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
                                ± {activeHeroService.days} hari
                              </p>
                            </div>
                            <div className="p-3 sm:p-4">
                              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                                Standar file
                              </p>
                              <p className="mt-1 font-mono text-xs font-semibold text-[var(--accent)] sm:text-sm">
                                CMYK · PDF
                              </p>
                            </div>
                          </div>

                          {/* CMYK Studio Bar + Key Guarantees */}
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                              <span className="size-2 rounded-full bg-cyan-400" aria-hidden="true" />
                              <span className="size-2 rounded-full bg-pink-500" aria-hidden="true" />
                              <span className="size-2 rounded-full bg-yellow-400" aria-hidden="true" />
                              <span className="size-2 rounded-full bg-[var(--text-muted)]" aria-hidden="true" />
                              <span className="ml-1 uppercase tracking-[0.1em] text-[var(--text-muted)]">Siap cetak studio</span>
                            </span>
                            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                              Preview ACC · Garansi revisi
                            </span>
                          </div>
                        </div>

                        {/* Clear Action Bar */}
                        <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--border)] pt-4">
                          <AppLink
                            href={'/order?layanan=' + encodeURIComponent(activeHeroService.id)}
                            className="inline-flex min-h-11 flex-1 items-center justify-between rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-90 sm:text-sm"
                          >
                            <span>Pesan layanan ini</span>
                            <ArrowUpRight aria-hidden="true" className="size-4" />
                          </AppLink>
                          <AppLink
                            href="/kalkulator"
                            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--v2-bg-button-neutral)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--v2-bg-button-neutral-hover)] sm:text-sm"
                          >
                            Kalkulator
                          </AppLink>
                        </div>
                      </div>
                    </article>
                  </BlurFade>
                )}
              </div>
            </div>

            {/* Pintasan cepat */}
            <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-3 lg:grid-cols-4">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <li key={action.href}>
                    <AppLink
                      href={action.href}
                      className="group flex h-full items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 transition-all hover:border-[var(--accent)]/60 hover:bg-[var(--surface-hover)] sm:p-4"
                    >
                      <span
                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg "
                        style={{ background: action.soft, color: action.color }}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{action.label}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">
                          {action.hint}
                        </span>
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="ml-auto size-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                      />
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <div className="border-b border-[var(--border)]">
        <dl className="shell grid grid-cols-2 sm:grid-cols-4">
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              /*
               * Label di ATAS nilai (bukan kiri-kanan): pada 320/390 px kolom
               * hanya ~142–190 px, sehingga "1 hari" / "ULASAN KLIEN" bertabrakan
               * bila dipaksa satu baris. Tumpuk vertikal supaya tidak pernah
               * saling menimpa dan tetap mudah dipindai.
               */
              className={
                'flex min-w-0 flex-col justify-center gap-1 py-3.5 sm:py-4 ' +
                (index === 0
                  ? 'pr-4 sm:pr-6'
                  : index === 1
                    ? 'border-l border-[var(--border)] pl-4 sm:px-6'
                    : index === 2
                      ? 'max-sm:border-t max-sm:border-[var(--border)] pr-4 sm:border-l sm:border-[var(--border)] sm:px-6'
                      : 'max-sm:border-t max-sm:border-[var(--border)] border-l border-[var(--border)] pl-4 sm:pl-6')
              }
            >
              <dt className="font-mono text-[9px] uppercase leading-tight tracking-[0.1em] text-[var(--text-muted)] sm:text-[10px]">
                {stat.label}
              </dt>
              <dd className="min-w-0 font-display text-base font-semibold tabular-nums tracking-tight sm:text-lg">
                <NumberTicker
                  value={stat.value}
                  decimalPlaces={stat.decimals}
                  suffix={stat.suffix}
                />
              </dd>
            </div>
          ))}
        </dl>
        </div>

        {/* ---------------- Marquee kategori (Magic UI) ---------------- */}
        <div className="overflow-hidden border-b border-[var(--border)] bg-[var(--bg-subtle)]">
          <Marquee pauseOnHover gap={2.5} duration={34} className="py-3.5">
            {[
              ...categories.map((category) => ({
                key: 'cat-' + category,
                label: CATEGORY_STYLE[category].label,
                color: CATEGORY_STYLE[category].color,
              })),
              ...services.map((service) => ({
                key: 'svc-' + service.id,
                label: service.name,
                color: CATEGORY_STYLE[service.category].color,
              })),
              { key: 'identitas', label: 'Identitas visual', color: 'var(--brand-1)' },
              { key: 'kemasan', label: 'Kemasan', color: 'var(--brand-4)' },
              { key: 'apparel', label: 'Apparel', color: 'var(--brand-5)' },
            ].map((item) => (
              <span
                key={item.key}
                className="inline-flex shrink-0 items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]"
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full"
                  style={{ background: item.color }}
                />
                {item.label}
              </span>
            ))}
          </Marquee>
        </div>

        {/* ---------------- Katalog unggulan ---------------- */}
        <section className="shell py-16 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Katalog</p>
              <h2 className="display-2 mt-3 text-balance">Yang paling sering dipesan.</h2>
            </div>
            <AppLink
              href="/katalog"
              className="link-underline inline-flex items-center gap-1.5 pb-1 text-sm font-medium"
            >
              Semua layanan
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </AppLink>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredServices.map((service, index) => {
              const style = CATEGORY_STYLE[service.category];
              const Icon = style.icon;
              return (
                <BlurFade key={service.id} delay={index * 0.04}>
                  <MagicCard
                    className="card-lift h-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]"
                    gradientColor={style.color}
                    gradientOpacity={0.16}
                  >
                    <AppLink href={'/order?layanan=' + service.id} className="flex h-full flex-col">
                      <div
                        className="relative flex h-40 items-center justify-center overflow-hidden border-b border-[var(--border)] px-6"
                        style={{
                          backgroundImage:
                            'radial-gradient(110% 130% at 50% 0%, ' +
                            style.soft +
                            ', transparent 70%)',
                        }}
                      >
                        <ServiceIllustration
                          service={service}
                          framed={false}
                          className="h-32 w-full text-[var(--text-primary)]"
                        />
                        <span className="absolute left-4 top-3 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span
                          className="absolute right-4 top-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em]"
                          style={{ background: style.soft, color: style.color }}
                        >
                          <Icon className="size-2.5" />
                          {style.label}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="eyebrow">± {service.days} hari kerja</span>
                          <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full"
                            style={{ background: style.color }}
                          />
                        </div>
                        <h3 className="mt-3 font-display text-lg font-semibold tracking-[-0.02em]">
                          {service.name}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {service.blurb}
                        </p>
                        <div className="mt-auto flex items-center justify-between pt-5">
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--accent)]">
                            {priceLabel(service)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors group-hover/magic-card:text-[var(--accent)]">
                            <span>Pesan</span>
                            <ArrowUpRight aria-hidden="true" className="size-3.5" />
                          </span>
                        </div>
                      </div>
                    </AppLink>
                  </MagicCard>
                </BlurFade>
              );
            })}
          </div>
        </section>

        {/* ---------------- Kenapa in.torma ---------------- */}
        <section className="shell grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <p className="eyebrow">Kenapa in.torma</p>
            <h2 className="display-2 mt-3 text-balance">
              Dibuat untuk jelas, bukan tebak-tebakan.
            </h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Kami merapikan proses desain dan cetak supaya kamu tahu apa yang dipesan, berapa
              biayanya, dan kapan selesainya.
            </p>
            <AppLink href="/kalkulator" className="btn btn-outline mt-7">
              <span>Coba kalkulator cetak</span>
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </AppLink>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
            {REASONS.map((reason, index) => {
              const Icon = reason.icon;
              return (
                <li key={reason.title} className="h-full">
                  <BlurFade className="h-full" delay={index * 0.04}>
                    <ShiningCard className="h-full rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--accent)]">
                      <span
                        className="inline-flex size-9 items-center justify-center rounded-lg"
                        style={{ background: reason.soft, color: reason.color }}
                      >
                        <Icon className="size-4" />
                      </span>
                      <h3 className="mt-4 font-display text-base font-semibold tracking-[-0.01em]">
                        {reason.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {reason.desc}
                      </p>
                    </ShiningCard>
                  </BlurFade>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------------- Ulasan ---------------- */}
        {approvedReviews.length > 0 && (
          <section className="border-y border-[var(--border)] bg-[var(--bg-subtle)]">
            <div className="shell py-16 md:py-24">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow">Ulasan</p>
                  <h2 className="display-2 mt-3 text-balance">Kata mereka yang sudah pesan.</h2>
                </div>
                <div className="flex items-center gap-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
                  <Stars value={rating} className="size-4" />
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    {rating.toFixed(1)} · {approvedReviews.length} ulasan
                  </span>
                </div>
              </div>

              <div className="mt-10 grid gap-4 md:grid-cols-3">
                {approvedReviews.slice(0, 3).map((review, index) => (
                  <BlurFade key={review.id} delay={index * 0.05}>
                    <GlowCard className="h-full">
                      <figure className="flex h-full flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)] p-6">
                        <Stars value={review.rating} />
                        <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                          &ldquo;{review.comment}&rdquo;
                        </blockquote>
                        <figcaption className="mt-6 flex items-center gap-3 border-t border-[var(--border)] pt-4">
                          <span className="inline-flex size-9 items-center justify-center rounded-full bg-[image:var(--gradient-cool)] font-display text-xs font-semibold text-[var(--on-accent)]">
                            {review.name.slice(0, 1).toUpperCase()}
                          </span>
                          <span>
                            <p className="font-display text-sm font-semibold">{review.name}</p>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{review.role}</p>
                          </span>
                        </figcaption>
                      </figure>
                    </GlowCard>
                  </BlurFade>
                ))}
              </div>

              <AppLink
                href="/ulasan"
                className="link-underline mt-8 inline-flex items-center gap-1.5 text-sm font-medium"
              >
                Baca semua ulasan
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>
          </section>
        )}

        {/* ---------------- Pembayaran ---------------- */}
        <section className="shell grid items-center gap-10 overflow-x-clip py-16 md:py-24 lg:grid-cols-12 lg:gap-12">
          <div className="order-2 flex items-center justify-center py-4 lg:order-1 lg:col-span-7">
            <div className="bca-home-card relative w-full max-w-[11.6cm]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-12 -z-10 rounded-full opacity-70 blur-3xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255, 255, 255, 0.07) 0%, transparent 70%)',
                }}
              />
              <Suspense fallback={<div className="bca-card-slot" aria-hidden="true" />}>
                <BcaBankCard
                  bankName={settings.bankName}
                  bankAccount={settings.bankAccount}
                  bankHolder={settings.bankHolder}
                />
              </Suspense>
            </div>
          </div>
          <div className="order-1 lg:order-2 lg:col-span-5">
            <p className="eyebrow">Pembayaran</p>
            <h2 className="display-2 mt-3 text-balance">
              Bayar sekali, pantau sepanjang produksi.
            </h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Transfer ke rekening resmi, konfirmasi pembayaran, lalu ikuti status produksi lewat
              kode pesanan. Nota dan rincian biaya selalu bisa diunduh.
            </p>
            <ul className="mt-7 space-y-3">
              {[
                'Nominal tagihan jelas, termasuk opsi tambahan.',
                'Konfirmasi pembayaran langsung dari halaman lacak.',
                'Nota PDF siap disimpan atau dicetak.',
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm text-[var(--text-secondary)]"
                >
                  <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-cool)] text-[var(--on-accent)]">
                    <Check aria-hidden="true" className="size-2.5" strokeWidth={3} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <AppLink href="/lacak" className="btn btn-outline">
                Lacak pesanan
              </AppLink>
              <a
                href={waHref(
                  settings.waNumber,
                  'Halo in.torma, saya ingin bertanya tentang pembayaran.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
              >
                WhatsApp {formatWaDisplay(settings.waNumber)}
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </a>
            </div>
          </div>
        </section>

        {/* ---------------- FAQ ---------------- */}
        <section className="border-t border-[var(--border)]">
          <div className="shell grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-4">
              <p className="eyebrow">FAQ</p>
              <h2 className="display-3 mt-3 text-balance">Pertanyaan yang sering muncul.</h2>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-[var(--text-secondary)]">
                Belum menemukan jawabannya? Tim kami siap membantu lewat WhatsApp.
              </p>
              <AppLink
                href="/faq"
                className="link-underline mt-5 inline-flex items-center gap-1.5 text-sm font-medium"
              >
                Lihat semua FAQ
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>

            <div className="lg:col-span-8">
              <ul className="border-t border-[var(--border)]">
                {FAQS.slice(0, 4).map((faq, index) => {
                  const open = openFaq === index;
                  return (
                    <li key={faq.q} className="border-b border-[var(--border)]">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(open ? null : index)}
                        aria-expanded={open}
                        aria-controls={'faq-panel-' + index}
                        className="group flex w-full cursor-pointer items-start justify-between gap-3 py-5 text-left sm:gap-6"
                      >
                        <span className="min-w-0 font-display text-base font-medium tracking-[-0.01em] transition-colors group-hover:text-[var(--accent)] group-focus-visible:text-[var(--accent)] sm:text-lg">
                          {faq.q}
                        </span>
                        <span
                          aria-hidden="true"
                          className={
                            open
                              ? 'mt-1 inline-flex size-6 shrink-0 rotate-45 items-center justify-center rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)] transition-transform duration-200'
                              : 'mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--text-secondary)] transition-transform duration-200'
                          }
                        >
                          <span className="relative block size-2.5">
                            <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-current" />
                            <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-current" />
                          </span>
                        </span>
                      </button>
                      <div
                        id={'faq-panel-' + index}
                        hidden={!open}
                        className="pb-5 pr-10 text-sm leading-relaxed text-[var(--text-secondary)]"
                      >
                        {faq.a}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        <BundleShowcase />

        {/* ---------------- CTA penutup ---------------- */}
        <section className="relative overflow-hidden border-t border-[var(--border)]">
          <div className="surface-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
          <GrainyBackground opacity={0.1} />
          <div className="shell relative py-16 text-center md:py-24">
            <p className="eyebrow">Siap mulai</p>
            <h2 className="display-2 mx-auto mt-4 max-w-3xl text-balance">
              Punya ide? Kami bantu{' '}
              <span className="font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] decoration-2 underline-offset-4">wujudkan.</span>
            </h2>
            <p className="lede mx-auto mt-4 max-w-xl">
              Pilih layanan, atur spesifikasi, dan lihat estimasi biaya dalam hitungan menit.
            </p>
            <StackedActionCard
              className="mx-auto mt-8 max-w-md text-left"
              title="Fokus hari ini"
              subtitle="Mulai dari langkah yang paling dekat dengan kebutuhan cetakmu."
              actions={[
                { href: '/order', label: 'Mulai pesan sekarang', meta: 'Order' },
                { href: '/katalog', label: 'Lihat katalog layanan', meta: 'Katalog' },
                { href: '/kalkulator', label: 'Hitung estimasi cetak', meta: 'Hitung' },
              ]}
            />
            <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              {services.length} layanan · {minDays}–7 hari kerja · Garansi revisi
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
