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
} from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { priceLabel } from '../../lib/pricing';
import { FAQS } from '../../lib/catalog-data';
import { formatWaDisplay, waHref } from '../../lib/format';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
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
              <Star className={className + ' fill-[var(--star)] text-[var(--star)]'} />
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
            className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-20"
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
                  className="mt-5 flex w-full max-w-lg items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-sm)] transition-colors focus-within:border-[var(--accent)] sm:mt-7"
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
                  <button type="submit" className="btn btn-primary btn-sm shrink-0">
                    Cari
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-6">
                  <AppLink href="/order" className="btn btn-outline btn-sm">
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
              </div>

              <div className="lg:col-span-6">
                {activeHeroService && (
                  <BlurFade delay={0.06}>
                    <article className="relative isolate overflow-hidden rounded-[var(--radius-xl)] bg-[var(--text-primary)] text-[var(--bg)] shadow-[var(--shadow-pop)]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-[0.12]"
                        style={{
                          backgroundImage:
                            'linear-gradient(to right, var(--bg) 1px, transparent 1px), linear-gradient(to bottom, var(--bg) 1px, transparent 1px)',
                          backgroundSize: '32px 32px',
                          maskImage: 'radial-gradient(ellipse at 50% 45%, black 15%, transparent 78%)',
                        }}
                      />
                      <div className="relative flex min-h-[240px] flex-col p-3 sm:min-h-[380px] sm:p-7 lg:min-h-[430px]">
                        <div className="flex items-center justify-between gap-4">
                          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[var(--bg)]/70 sm:text-[10px]">
                            Pilihan studio
                          </p>
                          <span className="font-mono text-[10px] tabular-nums text-[var(--bg)]/55">
                            {String(heroIdx + 1).padStart(2, '0')} / {String(showcaseServices.length).padStart(2, '0')}
                          </span>
                        </div>

                        <div className="relative flex flex-1 items-center justify-center py-1 sm:py-5">
                          <div
                            aria-hidden="true"
                            className="absolute h-[72%] w-[68%] rotate-[-3deg] rounded-sm border border-[var(--bg)]/20 bg-[var(--bg)]/12 shadow-[0_24px_70px_rgba(0,0,0,0.16)] transition-transform duration-500"
                          />
                          <div className="relative flex h-[112px] w-[76%] max-w-[360px] items-center justify-center border border-[var(--bg)]/15 bg-[var(--bg)] px-5 shadow-[0_16px_44px_rgba(0,0,0,0.14)] sm:h-[270px] sm:px-6 lg:h-[300px]">
                            <span className="absolute left-2.5 top-2.5 font-mono text-[7px] uppercase tracking-[0.14em] text-[var(--text-muted)] sm:left-3 sm:top-3 sm:text-[8px] sm:tracking-[0.16em]">
                              in.torma / studi {String(heroIdx + 1).padStart(2, '0')}
                            </span>
                            <ServiceIllustration
                              service={activeHeroService}
                              framed={false}
                              className="relative h-[72%] w-full max-w-[310px] text-[var(--text-primary)]"
                            />
                            <span className="absolute bottom-2.5 right-2.5 font-mono text-[7px] uppercase tracking-[0.12em] text-[var(--text-muted)] sm:bottom-3 sm:right-3 sm:text-[8px] sm:tracking-[0.14em]">
                              {activeHeroService.category} / karya
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--bg)]/20 pt-2 sm:items-end sm:pt-4">
                          <div className="min-w-0">
                            <div className="mb-1 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-[var(--bg)]/60 sm:mb-1.5 sm:text-[9px] sm:tracking-[0.16em]">
                              <activeCategory.icon aria-hidden="true" className="size-3" />
                              {activeCategory.label} · ± {activeHeroService.days} hari
                            </div>
                            <h2 className="truncate font-display text-base font-semibold tracking-[-0.035em] sm:text-xl">
                              {activeHeroService.name}
                            </h2>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <p className="font-mono text-[11px] font-medium tabular-nums text-[var(--bg)]/80 sm:text-xs">
                              {priceLabel(activeHeroService)}
                            </p>
                            <div
                              role="tablist"
                              aria-label="Pilih pratinjau layanan"
                              className="flex min-h-11 items-center gap-2 border-l border-[var(--bg)]/20 pl-3"
                            >
                              {showcaseServices.map((service, index) => (
                                <button
                                  key={service.id}
                                  type="button"
                                  role="tab"
                                  aria-label={'Pratinjau ' + (HERO_TAB_LABELS[service.id] ?? service.name)}
                                  aria-selected={index === heroIdx}
                                  onClick={() => setHeroIdx(index)}
                                  className="group inline-flex size-11 cursor-pointer items-center justify-center rounded-full"
                                >
                                  <span
                                    aria-hidden="true"
                                    className={
                                      index === heroIdx
                                        ? 'size-2.5 rounded-full bg-[var(--bg)]'
                                        : 'size-2.5 rounded-full border border-[var(--bg)]/50 transition-colors group-hover:bg-[var(--bg)]/60'
                                    }
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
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
                      className="group flex h-full items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3 transition-colors hover:border-[var(--accent)] sm:p-4"
                    >
                      <span
                        className="inline-flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-md)]"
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
        <section className="shell grid items-center gap-10 py-16 md:py-24 lg:grid-cols-12 lg:gap-12">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <div className="relative isolate overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] px-4 py-6 shadow-[var(--shadow-pop)] sm:px-8 sm:py-8 lg:px-10 lg:py-9">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-35 dark:opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
                  backgroundSize: '36px 36px',
                  maskImage: 'radial-gradient(ellipse at 50% 50%, black 20%, transparent 80%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(58% 54% at 50% 48%, rgba(254, 80, 13, 0.16), transparent 72%)',
                }}
              />

              <div className="relative flex items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                  <span aria-hidden="true" className="size-2 rounded-full bg-[var(--success)]" />
                  Rekening resmi studio
                </p>
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  3D · Interaktif
                </span>
              </div>

              <div className="relative flex items-center justify-center py-8 sm:py-12 lg:py-16">
                <div className="w-full max-w-[8.7cm] origin-center transition-transform duration-300 sm:scale-[1.08] lg:scale-[1.2]">
                  <Suspense fallback={<div className="bca-card-slot" aria-hidden="true" />}>
                    <BcaBankCard
                      bankName={settings.bankName}
                      bankAccount={settings.bankAccount}
                      bankHolder={settings.bankHolder}
                    />
                  </Suspense>
                </div>
              </div>

              <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                <span>BI-FAST · IDR</span>
                <span>{settings.bankName} · Kode 014</span>
                <span className="text-[var(--text-secondary)]">Arahkan kursor / klik Balik</span>
              </div>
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
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <AppLink href="/order" className="btn btn-primary btn-lg">
                <span className="inline-flex items-center gap-2">
                  Mulai pesan
                  <ArrowRight aria-hidden="true" className="size-4" />
                </span>
              </AppLink>
              <AppLink href="/katalog" className="btn btn-outline btn-lg">
                Lihat katalog
              </AppLink>
            </div>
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
