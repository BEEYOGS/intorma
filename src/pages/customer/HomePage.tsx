import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Camera,
  Check,
  CreditCard,
  ImagePlus,
  Package,
  Palette,
  Printer,
  Search,
  Shapes,
  Shirt,
  Sparkles,
  Star,
  Sticker,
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
const BcaBankCard = lazy(() =>
  import('../../components/ui/BcaBankCard').then((m) => ({ default: m.BcaBankCard })),
);
import { NumberTicker } from '../../components/ui/magic/number-ticker';
import { BlurFade } from '../../components/ui/magic/blur-fade';
import { isiBintang } from '../../lib/star-rating';
import type { Service, ServiceCategory } from '../../lib/types';

type ExplorerTab = 'all' | 'design' | 'print';

const CATEGORY_STYLE: Record<
  ServiceCategory,
  { label: string; color: string; icon: React.ComponentType<{ className?: string }> }
> = {
  design: { label: 'Desain', color: 'var(--text-secondary)', icon: Palette },
  print: { label: 'Cetak', color: 'var(--text-secondary)', icon: Printer },
  other: { label: 'Lainnya', color: 'var(--text-secondary)', icon: Sparkles },
};

const REASONS = [
  {
    code: '01',
    title: 'Harga terbuka sejak awal',
    desc: 'Total dihitung langsung dari spesifikasi yang dipilih. Tidak ada biaya tambahan mendadak.',
    icon: Wallet,
  },
  {
    code: '02',
    title: 'Satu kode untuk semuanya',
    desc: 'Simpan satu kode pesanan untuk melihat status produksi, tagihan, dan nota resmi.',
    icon: Sparkles,
  },
  {
    code: '03',
    title: 'Desain & cetak menyatu',
    desc: 'Logo, kemasan, spanduk, sampai kaos DTF dikerjakan di satu studio yang konsisten.',
    icon: Palette,
  },
  {
    code: '04',
    title: 'Komunikasi langsung',
    desc: 'Diskusi revisi, ACC preview, atau kebutuhan ukuran khusus langsung lewat tim studio.',
    icon: Check,
  },
];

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

/**
 * Bintang rating kuning dengan dukungan SETENGAH bintang.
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
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('all');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [search, setSearch] = useState('');
  const recentOrders = useMemo(() => readStringList(STORAGE_KEYS.recentOrders).slice(0, 3), []);

  const displayedServices = useMemo(() => {
    const list =
      explorerTab === 'all'
        ? services
        : services.filter((s) => s.category === explorerTab);
    return list.slice(0, 6);
  }, [services, explorerTab]);

  const approvedReviews = reviews.filter((review) => review.approved);
  const rating = approvedReviews.length
    ? approvedReviews.reduce((sum, review) => sum + review.rating, 0) / approvedReviews.length
    : 5;
  const minDays = services.length ? Math.min(...services.map((service) => service.days)) : 0;

  const stats = [
    { label: 'Layanan aktif', value: services.length, decimals: 0, suffix: '' },
    { label: 'Estimasi tercepat', value: minDays, decimals: 0, suffix: ' hari' },
    { label: 'Ulasan klien', value: approvedReviews.length, decimals: 0, suffix: '' },
    { label: 'Rating rata-rata', value: rating, decimals: 1, suffix: ' / 5' },
  ];

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const q = search.trim();
    navigate(q ? '/katalog?q=' + encodeURIComponent(q) : '/katalog');
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* ---------------- Hero: Iconic OpenCode Console Split ---------------- */}
        <section className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell pt-10 pb-8 sm:pt-14 sm:pb-10 lg:pt-16 lg:pb-12">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left: Calm typography, single search command, focused actions */}
              <div className="min-w-0 lg:col-span-7">
                <p className="inline-flex items-center gap-2 font-mono text-[11px] text-[var(--v2-text-faint)]">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--v2-success-fg)]" />
                  <span>in.torma · Singkawang · Desain &amp; Cetak</span>
                </p>

                <h1 className="mt-4 max-w-[18ch] text-[2rem] font-semibold leading-[1.08] tracking-[-0.035em] text-[var(--v2-text-base)] text-balance sm:text-[2.75rem] lg:text-[3.125rem]">
                  Desain &amp; cetak presisi,{' '}
                  <span className="text-[var(--v2-text-muted)]">harga jelas sejak awal.</span>
                </h1>

                <p className="mt-4 max-w-lg text-[14px] leading-6 text-[var(--v2-text-muted)]">
                  Hitung spesifikasi otomatis, pesan online tanpa tebak biaya, dan pantau progres
                  produksi dari satu kode pesanan.
                </p>

                <form
                  role="search"
                  onSubmit={submitSearch}
                  className="mt-6 flex w-full max-w-lg items-center gap-1.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-1 shadow-[var(--v2-elevation-input)] transition-colors focus-within:border-[var(--v2-border-focus)]"
                >
                  <Search aria-hidden="true" className="ml-2.5 size-4 shrink-0 text-[var(--v2-text-faint)]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari spanduk, logo, kartu nama, kaos..."
                    aria-label="Cari layanan"
                    className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-[13px] text-[var(--v2-text-base)] outline-none placeholder:text-[var(--v2-text-faint)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
                  />
                  <button
                    type="submit"
                    className="oc-btn oc-btn-primary h-11 shrink-0 px-4 text-xs font-semibold"
                  >
                    Cari
                  </button>
                </form>

                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <AppLink
                    href="/order"
                    className="oc-btn oc-btn-primary h-11 px-4 text-xs font-semibold"
                  >
                    <span>Mulai pesan</span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                  <AppLink
                    href="/kalkulator"
                    className="oc-btn oc-btn-neutral h-11 px-4 text-xs font-medium"
                  >
                    <Calculator aria-hidden="true" className="size-3.5" />
                    <span>Hitung cetak</span>
                  </AppLink>
                  <AppLink
                    href="/katalog"
                    className="inline-flex min-h-11 items-center gap-1 px-2 text-xs font-medium text-[var(--v2-text-muted)] transition-colors hover:text-[var(--v2-text-base)]"
                  >
                    <span>Lihat katalog</span>
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                </div>

                {recentOrders.length > 0 && (
                  <div className="mt-5 flex w-full max-w-lg flex-wrap items-center gap-1.5">
                    <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                      Pesanan terakhir
                    </span>
                    {recentOrders.map((code) => (
                      <AppLink
                        key={code}
                        href={'/lacak/' + encodeURIComponent(code)}
                        className="oc-tag comfort-target h-6 cursor-pointer px-2 font-mono text-[11px] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]"
                      >
                        {code}
                      </AppLink>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Signature Royal Blue Stacked Action Card right in Viewport 1 */}
              <div className="lg:col-span-5">
                <StackedActionCard
                  className="mx-auto max-w-md lg:ml-auto lg:mr-0"
                  title="Fokus hari ini"
                  subtitle="Pilih langkah tercepat untuk mulai pesanan atau cek produksi:"
                  actions={[
                    { href: '/order', label: 'Buat pesanan baru', meta: 'Order' },
                    { href: '/kalkulator', label: 'Hitung estimasi cetak', meta: 'Hitung' },
                    { href: '/lacak', label: 'Lacak kode pesanan', meta: 'Lacak' },
                    { href: '/katalog', label: 'Lihat katalog layanan', meta: 'Katalog' },
                  ]}
                />
                <p className="mx-auto mt-3 max-w-md px-1 font-mono text-[11px] text-[var(--v2-text-faint)] lg:ml-auto lg:mr-0">
                  {services.length} layanan aktif · mulai {minDays} hari kerja · garansi revisi
                </p>
              </div>
            </div>
          </div>

          {/* Quiet integrated KPI hairline bar */}
          <div className="border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)]/40">
            <dl className="shell grid grid-cols-2 sm:grid-cols-4">
              {stats.map((stat, index) => (
                <div
                  key={stat.label}
                  className={
                    'flex min-w-0 flex-col justify-center gap-1 py-3.5 sm:py-4 ' +
                    (index === 0
                      ? 'pr-4 sm:pr-6'
                      : index === 1
                        ? 'border-l border-[var(--v2-border-muted)] pl-4 sm:px-6'
                        : index === 2
                          ? 'max-sm:border-t max-sm:border-[var(--v2-border-muted)] pr-4 sm:border-l sm:border-[var(--v2-border-muted)] sm:px-6'
                          : 'max-sm:border-t max-sm:border-[var(--v2-border-muted)] border-l border-[var(--v2-border-muted)] pl-4 sm:pl-6')
                  }
                >
                  <dt className="font-mono text-[9px] uppercase leading-tight tracking-[0.1em] text-[var(--v2-text-faint)] sm:text-[10px]">
                    {stat.label}
                  </dt>
                  <dd className="min-w-0 font-mono text-base font-semibold tabular-nums tracking-tight text-[var(--v2-text-base)] sm:text-lg">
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
        </section>

        {/* ---------------- Layanan Populer (0-delay crisp console grid) ---------------- */}
        <section className="shell py-14 md:py-16">
          <div className="flex flex-col gap-4 border-b border-[var(--v2-border-muted)] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                Layanan populer
              </p>
              <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)] sm:text-2xl">
                Paling sering dipesan.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Filter layanan beranda"
                className="inline-flex items-center gap-0.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-0.5"
              >
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'design', label: 'Desain' },
                    { key: 'print', label: 'Cetak' },
                  ] as const
                ).map((tab) => {
                  const active = explorerTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setExplorerTab(tab.key)}
                      className={`inline-flex min-h-8 cursor-pointer items-center rounded-[4px] px-3 text-xs transition-colors ${
                        active
                          ? 'bg-[var(--v2-bg-layer-02)] font-medium text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                          : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <AppLink href="/katalog" className="oc-btn oc-btn-neutral h-9 px-3 text-xs">
                <span>Semua ({services.length})</span>
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </AppLink>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {displayedServices.map((service, index) => {
              const style = CATEGORY_STYLE[service.category];
              const Icon = serviceIcon(service);
              return (
                <AppLink
                  key={service.id}
                  href={'/order?layanan=' + service.id}
                  className="group flex h-full flex-col rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5 transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[#1e1e1e]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]">
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <span className="oc-tag uppercase">{style.label}</span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                      {String(index + 1).padStart(2, '0')} · ±{service.days}h
                    </span>
                  </div>

                  <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                    {service.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                    {service.blurb}
                  </p>

                  <div className="mt-auto pt-4">
                    <div className="flex items-center justify-between border-t border-[var(--v2-border-muted)] pt-3.5">
                      <span className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
                        {priceLabel(service).replace(/^Mulai\s+/i, '')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--v2-text-muted)] transition-colors group-hover:text-[var(--v2-text-base)]">
                        <span>Pesan</span>
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </span>
                    </div>
                  </div>
                </AppLink>
              );
            })}
          </div>
        </section>

        {/* ---------------- Paket Bundling ---------------- */}
        <BundleShowcase />

        {/* ---------------- Kenapa in.torma: Flat 2x2 Hairline Matrix ---------------- */}
        <section className="border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell grid gap-8 py-14 md:py-16 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                Standar studio
              </p>
              <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)] sm:text-2xl">
                Dirancang jelas, bukan tebak-tebakan.
              </h2>
              <p className="mt-2.5 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                Supaya kamu selalu tahu apa yang dipesan, berapa biayanya, dan kapan selesainya.
              </p>
              <AppLink href="/kalkulator" className="oc-btn oc-btn-neutral mt-5 h-10 px-3.5 text-xs">
                <span>Buka kalkulator cetak</span>
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </AppLink>
            </div>

            <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)] sm:grid-cols-2 lg:col-span-8">
              {REASONS.map((reason) => {
                const Icon = reason.icon;
                return (
                  <li key={reason.title} className="bg-[var(--v2-bg-layer-01)] p-5 sm:p-6">
                    <BlurFade duration={0.18} yOffset={0} blur="0px">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex size-8 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]">
                          <Icon aria-hidden="true" className="size-4" />
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                          {reason.code}
                        </span>
                      </div>
                      <h3 className="mt-4 text-[14px] font-semibold tracking-[-0.015em] text-[var(--v2-text-base)]">
                        {reason.title}
                      </h3>
                      <p className="mt-1.5 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                        {reason.desc}
                      </p>
                    </BlurFade>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ---------------- Pembayaran ---------------- */}
        <section className="shell grid items-center gap-10 overflow-x-clip py-16 md:py-24 lg:grid-cols-12 lg:gap-12">
          <div className="order-2 flex items-center justify-center py-2 lg:order-1 lg:col-span-7">
            <div className="bca-home-card relative w-full max-w-[11.6cm]">
              <Suspense fallback={<div className="bca-card-slot" aria-hidden="true" />}>
                <BcaBankCard
                  bankName={settings.bankName}
                  bankAccount={settings.bankAccount}
                  bankHolder={settings.bankHolder}
                />
              </Suspense>
              <p className="mt-3 text-center font-mono text-[11px] text-[var(--v2-text-faint)]">
                {settings.bankName} · Kode 014 · Bebas biaya BI-FAST · Klik Balik untuk panduan
              </p>
            </div>
          </div>
          <div className="order-1 lg:order-2 lg:col-span-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
              Pembayaran
            </p>
            <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)] sm:text-2xl">
              Bayar sekali, pantau sepanjang produksi.
            </h2>
            <p className="mt-3 max-w-md text-[13px] leading-6 text-[var(--v2-text-muted)]">
              Transfer ke rekening resmi studio, konfirmasi langsung lewat halaman lacak, dan unduh
              nota PDF kapan saja.
            </p>
            <ul className="mt-5 divide-y divide-[var(--v2-border-muted)] rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[13px] text-[var(--v2-text-muted)]">
              {[
                'Nominal tagihan transparan termasuk opsi tambahan.',
                'Konfirmasi pembayaran langsung dari kode pesanan.',
                'Nota resmi siap disimpan atau dicetak.',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5 px-3.5 py-2.5">
                  <Check aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-success-fg)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">
              <AppLink href="/lacak" className="oc-btn oc-btn-primary h-10 px-4 text-xs font-semibold">
                Lacak pesanan
              </AppLink>
              <a
                href={waHref(
                  settings.waNumber,
                  'Halo in.torma, saya ingin bertanya tentang pembayaran.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="oc-btn oc-btn-neutral h-10 px-3.5 text-xs"
              >
                <span>WhatsApp {formatWaDisplay(settings.waNumber)}</span>
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* ---------------- Ulasan ---------------- */}
        {approvedReviews.length > 0 && (
          <section className="border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)]/50">
            <div className="shell py-14 md:py-16">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--v2-border-muted)] pb-5">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                    Ulasan klien
                  </p>
                  <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)] sm:text-2xl">
                    Kata mereka yang sudah pesan.
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 py-1.5">
                    <Stars value={rating} className="size-3.5" />
                    <span className="font-mono text-xs tabular-nums text-[var(--v2-text-base)]">
                      {rating.toFixed(1)} · {approvedReviews.length}
                    </span>
                  </span>
                  <AppLink href="/ulasan" className="oc-btn oc-btn-neutral h-9 px-3 text-xs">
                    <span>Semua</span>
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                </div>
              </div>

              <div className="mt-5 grid gap-3 md:grid-cols-3">
                {approvedReviews.slice(0, 3).map((review) => (
                  <figure
                    key={review.id}
                    className="flex h-full flex-col rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5"
                  >
                    <Stars value={review.rating} />
                    <blockquote className="mt-3.5 flex-1 text-[13px] leading-6 text-[var(--v2-text-muted)]">
                      &ldquo;{review.comment}&rdquo;
                    </blockquote>
                    <figcaption className="mt-5 flex items-center gap-2.5 border-t border-[var(--v2-border-muted)] pt-3.5">
                      <span className="inline-flex size-7 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] font-mono text-[11px] font-semibold text-[var(--v2-text-base)]">
                        {review.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--v2-text-base)]">
                          {review.name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--v2-text-faint)]">
                          {review.role}
                        </p>
                      </span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ---------------- FAQ ---------------- */}
        <section className="border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell grid gap-8 py-14 md:py-16 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                FAQ
              </p>
              <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)] sm:text-2xl">
                Pertanyaan yang sering muncul.
              </h2>
              <p className="mt-2 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                Belum menemukan jawabannya? Hubungi tim kami langsung lewat WhatsApp.
              </p>
              <AppLink href="/faq" className="oc-btn oc-btn-neutral mt-5 h-9 px-3 text-xs">
                <span>Semua FAQ</span>
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </AppLink>
            </div>

            <div className="lg:col-span-8">
              <ul className="divide-y divide-[var(--v2-border-muted)] overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
                {FAQS.slice(0, 4).map((faq, index) => {
                  const open = openFaq === index;
                  return (
                    <li key={faq.q}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(open ? null : index)}
                        aria-expanded={open}
                        aria-controls={'faq-panel-' + index}
                        className="group flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[var(--v2-row-hover)]"
                      >
                        <span className="min-w-0 text-[14px] font-medium text-[var(--v2-text-base)]">
                          {faq.q}
                        </span>
                        <span
                          aria-hidden="true"
                          className={
                            open
                              ? 'inline-flex size-6 shrink-0 rotate-45 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] transition-transform duration-150'
                              : 'inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] text-[var(--v2-text-muted)] transition-transform duration-150'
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
                        className="px-5 pb-4 pr-12 text-[13px] leading-6 text-[var(--v2-text-muted)]"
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
      </main>

      <Footer />
    </div>
  );
}
