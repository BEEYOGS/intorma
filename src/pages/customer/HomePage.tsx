import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Palette,
  Printer,
  Sparkles,
  Star,
  Timer,
  Wallet,
} from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { priceLabel } from '../../lib/pricing';
import { FAQS } from '../../lib/catalog-data';
import { formatWaDisplay, waHref } from '../../lib/format';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
import { BcaBankCard } from '../../components/ui/BcaBankCard';
import { Marquee } from '../../components/ui/magic/marquee';
import { BorderBeam } from '../../components/ui/magic/border-beam';
import { NumberTicker } from '../../components/ui/magic/number-ticker';
import { MagicCard } from '../../components/ui/magic/magic-card';
import { BlurFade } from '../../components/ui/magic/blur-fade';
import { AnimatedGradientText } from '../../components/ui/magic/animated-gradient-text';
import { shimmerButtonClasses, ShimmerLayer } from '../../components/ui/magic/shimmer-button';
import { GlowCard } from '../../components/ui/nyx/glow-card';
import { ShiningCard } from '../../components/ui/nyx/shining-card';
import { HaloRing } from '../../components/ui/nyx/halo-ring';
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
  other: { label: 'Lainnya', color: 'var(--brand-4)', soft: 'var(--brand-4-soft)', icon: Sparkles },
};

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Pilih & atur spesifikasi',
    desc: 'Tentukan layanan, ukuran, bahan, dan finishing yang kamu butuhkan.',
    color: '#a5b4fc',
    icon: Palette,
  },
  {
    num: '02',
    title: 'Lihat total otomatis',
    desc: 'Rincian biaya dan estimasi hari kerja muncul seketika, tanpa menebak.',
    color: '#67e8f9',
    icon: Timer,
  },
  {
    num: '03',
    title: 'Bayar & konfirmasi',
    desc: 'Transfer sesuai tagihan, lalu konfirmasi lewat halaman lacak atau WhatsApp.',
    color: '#fcd34d',
    icon: Wallet,
  },
  {
    num: '04',
    title: 'Produksi & pantau',
    desc: 'Ikuti progres tiap tahap sampai pesanan siap dikirim ke lokasimu.',
    color: '#6ee7b7',
    icon: Printer,
  },
];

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

function Stars({ value, className = 'size-3.5' }: { value: number; className?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={value.toFixed(1) + ' dari 5'}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          aria-hidden="true"
          className={
            index < Math.round(value)
              ? className + ' fill-[var(--star)] text-[var(--star)]'
              : className + ' text-[var(--border-strong)]'
          }
        />
      ))}
    </span>
  );
}

export function HomePage() {
  const { bootstrap } = useApp();
  const { services, settings, reviews } = bootstrap;
  const [heroIdx, setHeroIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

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
    {
      label: 'Layanan',
      value: services.length,
      decimals: 0,
      suffix: '',
      color: 'var(--brand-1)',
      soft: 'var(--brand-1-soft)',
      icon: Palette,
    },
    {
      label: 'Mulai dari',
      value: minDays,
      decimals: 0,
      suffix: ' hari',
      color: 'var(--brand-2)',
      soft: 'var(--brand-2-soft)',
      icon: Timer,
    },
    {
      label: 'Ulasan',
      value: approvedReviews.length,
      decimals: 0,
      suffix: '',
      color: 'var(--brand-3)',
      soft: 'var(--brand-3-soft)',
      icon: Star,
    },
    {
      label: 'Rating',
      value: rating,
      decimals: 1,
      suffix: ' /5',
      color: 'var(--brand-4)',
      soft: 'var(--brand-4-soft)',
      icon: Sparkles,
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* ---------------- Hero ---------------- */}
        <section className="relative overflow-hidden border-b border-[var(--border)]">
          <div className="surface-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="surface-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
          <GrainyBackground opacity={0.12} />

          <div className="shell relative grid gap-12 py-12 sm:py-16 lg:grid-cols-12 lg:gap-14 lg:py-24">
            <div className="flex flex-col justify-center lg:col-span-7">
              <p className="inline-flex w-fit items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/70 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)] backdrop-blur">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--brand-5)] opacity-70" />
                  <span className="relative inline-flex size-2 rounded-full bg-[var(--brand-5)]" />
                </span>
                Studio desain &amp; cetak · Indonesia
              </p>

              <h1 className="display-1 mt-6 text-balance">
                Ide kamu, dibikin{' '}
                <AnimatedGradientText className="animate-gradient">
                  kelihatan.
                </AnimatedGradientText>
              </h1>

              <p className="lede mt-6 max-w-xl">
                Desain identitas visual, materi kampanye, dan produksi cetak dalam satu alur
                terstruktur. Atur spesifikasi, lihat total biaya secara langsung, dan pantau
                progres produksi tanpa bolak-balik bertanya.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <AppLink href="/order" className={shimmerButtonClasses('btn-lg')}>
                  <ShimmerLayer />
                  <span className="relative z-10 inline-flex items-center gap-2">
                    Mulai pesan
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </span>
                </AppLink>
                <AppLink href="/katalog" className="btn btn-outline btn-lg">
                  <span>Jelajahi katalog</span>
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </AppLink>
              </div>

              <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {stats.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]/80 p-3.5 backdrop-blur transition-colors hover:border-[var(--accent)]"
                    >
                      <dt className="flex items-center gap-1.5">
                        <span
                          className="inline-flex size-5 items-center justify-center rounded-full"
                          style={{ background: stat.soft, color: stat.color }}
                        >
                          <Icon className="size-3" />
                        </span>
                        <span className="eyebrow">{stat.label}</span>
                      </dt>
                      <dd className="mt-2 font-display text-xl font-semibold tabular-nums">
                        <NumberTicker
                          value={stat.value}
                          decimalPlaces={stat.decimals}
                          suffix={stat.suffix}
                        />
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            <div className="lg:col-span-5">
              {activeHeroService && (
                <BlurFade delay={0.08}>
                  <div className="relative rounded-[var(--radius-xl)]">
                    <BorderBeam duration={9} borderWidth={1.5} />
                    <div className="relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-pop)]">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                        <span className="eyebrow">Pratinjau</span>
                        <div
                          role="tablist"
                          aria-label="Pilih pratinjau layanan"
                          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] p-1"
                        >
                          {showcaseServices.map((service, index) => {
                            const selected = index === heroIdx;
                            return (
                              <button
                                key={service.id}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                onClick={() => setHeroIdx(index)}
                                className={
                                  selected
                                    ? 'shrink-0 cursor-pointer rounded-full bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--accent)] ring-1 ring-[var(--accent)]/40'
                                    : 'shrink-0 cursor-pointer rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]'
                                }
                              >
                                {HERO_TAB_LABELS[service.id] ?? service.name.split(' ')[0]}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div
                        className="relative flex min-h-[240px] items-center justify-center overflow-hidden px-8 py-10"
                        style={{
                          backgroundImage:
                            'radial-gradient(120% 110% at 50% 0%, ' +
                            activeCategory.soft +
                            ', transparent 68%)',
                        }}
                      >
                        <HaloRing
                          className="absolute size-[220px]"
                          ringClassName="opacity-60"
                          duration={18}
                        />
                        <span className="absolute left-4 top-3 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                          {String(heroIdx + 1).padStart(2, '0')} /{' '}
                          {String(showcaseServices.length).padStart(2, '0')}
                        </span>
                        <ServiceIllustration
                          service={activeHeroService}
                          framed={false}
                          className="relative h-[210px] w-full max-w-[300px] text-[var(--text-primary)]"
                        />
                      </div>

                      <div className="border-t border-[var(--border)] p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p
                              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em]"
                              style={{ background: activeCategory.soft, color: activeCategory.color }}
                            >
                              <activeCategory.icon className="size-3" />
                              {activeCategory.label}
                            </p>
                            <h2 className="mt-2 truncate font-display text-lg font-semibold tracking-[-0.02em]">
                              {activeHeroService.name}
                            </h2>
                          </div>
                          <p className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--accent)]">
                            {priceLabel(activeHeroService)}
                          </p>
                        </div>
                        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {activeHeroService.blurb}
                        </p>
                        <div className="mt-4 flex items-center justify-between gap-3">
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            ± {activeHeroService.days} hari kerja
                          </span>
                          <AppLink
                            href={'/order?layanan=' + activeHeroService.id}
                            className="btn btn-primary btn-sm"
                          >
                            Pesan
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </AppLink>
                        </div>
                      </div>
                    </div>
                  </div>
                </BlurFade>
              )}
            </div>
          </div>
        </section>

        {/* ---------------- Marquee kategori (Magic UI) ---------------- */}
        <div className="border-b border-[var(--border)] bg-[var(--bg-subtle)]">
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

        {/* ---------------- Alur kerja ---------------- */}
        <section className="relative overflow-hidden bg-[#0b0918] text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{ backgroundImage: 'var(--gradient-mesh)' }}
          />
          <div
            aria-hidden="true"
            className="surface-grid pointer-events-none absolute inset-0 opacity-[0.18] invert"
          />
          <div className="shell relative py-16 md:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#a5b4fc]">
                  Alur kerja
                </p>
                <h2 className="display-2 mt-3 text-balance">Empat langkah, tanpa drama.</h2>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-white/65">
                Setiap pesanan punya spesifikasi tertulis dan status yang bisa kamu pantau sendiri.
              </p>
            </div>

            <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {WORKFLOW_STEPS.map((step, index) => {
                const Icon = step.icon;
                return (
                  <BlurFade key={step.num} delay={index * 0.05}>
                    <li className="group relative border-t border-white/15 pt-5">
                      <span
                        aria-hidden="true"
                        className="absolute -top-px left-0 h-px w-12 transition-all duration-500 group-hover:w-24"
                        style={{ background: step.color }}
                      />
                      <div className="flex items-center gap-2.5">
                        <span
                          className="inline-flex size-8 items-center justify-center rounded-lg bg-white/10"
                          style={{ color: step.color }}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-white/50">
                          {step.num}
                        </span>
                      </div>
                      <h3 className="mt-4 font-display text-lg font-semibold tracking-[-0.02em]">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/65">{step.desc}</p>
                    </li>
                  </BlurFade>
                );
              })}
            </ol>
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
                <BlurFade key={reason.title} delay={index * 0.04}>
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
                          <span className="inline-flex size-9 items-center justify-center rounded-full bg-[image:var(--gradient-cool)] font-display text-xs font-semibold text-white">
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
        <section className="shell grid items-center gap-10 py-16 md:py-24 lg:grid-cols-2 lg:gap-16">
          <div className="order-2 lg:order-1">
            <BcaBankCard
              bankName={settings.bankName}
              bankAccount={settings.bankAccount}
              bankHolder={settings.bankHolder}
            />
          </div>
          <div className="order-1 lg:order-2">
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
                  <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-cool)] text-white">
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
                        className="group flex w-full cursor-pointer items-start justify-between gap-6 py-5 text-left"
                      >
                        <span className="font-display text-base font-medium tracking-[-0.01em] transition-colors group-hover:text-[var(--accent)] sm:text-lg">
                          {faq.q}
                        </span>
                        <span
                          aria-hidden="true"
                          className={
                            open
                              ? 'mt-1 inline-flex size-6 shrink-0 rotate-45 items-center justify-center rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-200'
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
              <AnimatedGradientText variant="warm">wujudkan.</AnimatedGradientText>
            </h2>
            <p className="lede mx-auto mt-4 max-w-xl">
              Pilih layanan, atur spesifikasi, dan lihat estimasi biaya dalam hitungan menit.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <AppLink href="/order" className={shimmerButtonClasses('btn-lg')}>
                <ShimmerLayer />
                <span className="relative z-10 inline-flex items-center gap-2">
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
