import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Star } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { priceLabel } from '../../lib/pricing';
import { FAQS } from '../../lib/catalog-data';
import { formatWaDisplay, waHref } from '../../lib/format';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
import { BcaBankCard } from '../../components/ui/BcaBankCard';
import type { ServiceCategory } from '../../lib/types';

const HERO_SHOWCASE_IDS = ['logo', 'spanduk-flexi', 'kaos-dtf'];

const HERO_TAB_LABELS: Record<string, string> = {
  logo: 'Logo',
  'spanduk-flexi': 'Spanduk',
  'kaos-dtf': 'Kaos DTF',
};

const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  design: 'Desain',
  print: 'Cetak',
  other: 'Lainnya',
};

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Pilih & atur spesifikasi',
    desc: 'Tentukan layanan, ukuran, bahan, dan finishing yang kamu butuhkan.',
  },
  {
    num: '02',
    title: 'Lihat total otomatis',
    desc: 'Rincian biaya dan estimasi hari kerja muncul seketika, tanpa menebak.',
  },
  {
    num: '03',
    title: 'Bayar & konfirmasi',
    desc: 'Transfer sesuai tagihan, lalu konfirmasi lewat halaman lacak atau WhatsApp.',
  },
  {
    num: '04',
    title: 'Produksi & pantau',
    desc: 'Ikuti progres tiap tahap sampai pesanan siap dikirim ke lokasimu.',
  },
];

const REASONS = [
  {
    title: 'Harga terbuka sejak awal',
    desc: 'Total dihitung dari spesifikasi yang kamu pilih. Tidak ada biaya kejutan di tengah jalan.',
  },
  {
    title: 'Satu kode untuk semuanya',
    desc: 'Simpan kode pesanan untuk melihat status, rincian biaya, dan nota dalam satu halaman.',
  },
  {
    title: 'Desain dan cetak menyatu',
    desc: 'Butuh logo sekaligus spanduk? Keduanya dikerjakan dalam alur yang sama dan konsisten.',
  },
  {
    title: 'Komunikasi langsung',
    desc: 'Diskusikan revisi atau kebutuhan khusus langsung dengan tim melalui WhatsApp.',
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
              ? className + ' fill-current text-[var(--text-primary)]'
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
  const featuredServices = services.slice(0, 6);
  const approvedReviews = reviews.filter((review) => review.approved);
  const rating = approvedReviews.length
    ? approvedReviews.reduce((sum, review) => sum + review.rating, 0) / approvedReviews.length
    : 5;
  const minDays = services.length ? Math.min(...services.map((service) => service.days)) : 0;
  const categories = Array.from(new Set(services.map((service) => service.category)));

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="border-b border-[var(--border)]">
          <div className="shell grid gap-10 py-12 sm:py-16 lg:grid-cols-12 lg:gap-14 lg:py-24">
            <div className="flex flex-col justify-center lg:col-span-7">
              <p className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                <span className="live-dot text-[var(--text-primary)]" aria-hidden="true" />
                Studio desain &amp; cetak · Indonesia
              </p>

              <h1 className="display-1 mt-6">
                Ide kamu, dibikin{' '}
                <span className="text-[var(--text-muted)]">kelihatan.</span>
              </h1>

              <p className="lede mt-6 max-w-xl">
                Desain identitas visual, materi kampanye, dan produksi cetak dalam satu alur
                terstruktur. Atur spesifikasi, lihat total biaya secara langsung, dan pantau
                progres produksi tanpa bolak-balik bertanya.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <AppLink href="/order" className="btn btn-primary btn-lg">
                  <span>Mulai pesan</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </AppLink>
                <AppLink href="/katalog" className="btn btn-outline btn-lg">
                  <span>Jelajahi katalog</span>
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </AppLink>
              </div>

              <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
                <div className="bg-[var(--bg)] px-4 py-4">
                  <dt className="eyebrow">Layanan</dt>
                  <dd className="mt-2 font-display text-xl font-semibold tabular-nums">
                    {services.length}
                  </dd>
                </div>
                <div className="bg-[var(--bg)] px-4 py-4">
                  <dt className="eyebrow">Mulai dari</dt>
                  <dd className="mt-2 font-display text-xl font-semibold tabular-nums">
                    {minDays} hari
                  </dd>
                </div>
                <div className="bg-[var(--bg)] px-4 py-4">
                  <dt className="eyebrow">Ulasan</dt>
                  <dd className="mt-2 font-display text-xl font-semibold tabular-nums">
                    {approvedReviews.length}
                  </dd>
                </div>
                <div className="bg-[var(--bg)] px-4 py-4">
                  <dt className="eyebrow">Rating</dt>
                  <dd className="mt-2 font-display text-xl font-semibold tabular-nums">
                    {rating.toFixed(1)}
                    <span className="text-sm text-[var(--text-muted)]"> /5</span>
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-5">
              {activeHeroService && (
                <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-soft)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                    <span className="eyebrow">Pratinjau</span>
                    <div
                      role="tablist"
                      aria-label="Pilih pratinjau layanan"
                      className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--border)] p-1"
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
                                ? 'shrink-0 rounded-full bg-[var(--text-primary)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--bg)]'
                                : 'shrink-0 rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]'
                            }
                          >
                            {HERO_TAB_LABELS[service.id] ?? service.name.split(' ')[0]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden bg-[var(--bg-subtle)] px-8 py-10">
                    <span className="absolute left-4 top-3 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {String(heroIdx + 1).padStart(2, '0')} / {String(showcaseServices.length).padStart(2, '0')}
                    </span>
                    <ServiceIllustration
                      service={activeHeroService}
                      framed={false}
                      className="h-[210px] w-full max-w-[300px] text-[var(--text-primary)]"
                    />
                  </div>

                  <div className="border-t border-[var(--border)] p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="eyebrow">{CATEGORY_LABELS[activeHeroService.category]}</p>
                        <h2 className="mt-1.5 truncate font-display text-lg font-semibold tracking-[-0.02em]">
                          {activeHeroService.name}
                        </h2>
                      </div>
                      <p className="shrink-0 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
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
              )}
            </div>
          </div>
        </section>

        <div className="border-b border-[var(--border)] bg-[var(--bg-subtle)]">
          <div className="shell flex items-center gap-8 overflow-x-auto py-4">
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Dikerjakan
            </span>
            {categories.map((category) => (
              <span
                key={category}
                className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]"
              >
                {CATEGORY_LABELS[category]}
              </span>
            ))}
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              Identitas visual
            </span>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              Kemasan
            </span>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              Apparel
            </span>
          </div>
        </div>

        <section className="shell py-16 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Katalog</p>
              <h2 className="display-2 mt-3">Yang paling sering dipesan.</h2>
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
            {featuredServices.map((service, index) => (
              <AppLink
                key={service.id}
                href={'/order?layanan=' + service.id}
                className="group relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] transition-colors duration-200 hover:border-[var(--border-strong)]"
              >
                <div className="relative flex h-40 items-center justify-center border-b border-[var(--border)] bg-[var(--bg-subtle)] px-6">
                  <ServiceIllustration
                    service={service}
                    framed={false}
                    className="h-32 w-full text-[var(--text-primary)]"
                  />
                  <span className="absolute left-4 top-3 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">{CATEGORY_LABELS[service.category]}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      ± {service.days} hari
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-semibold tracking-[-0.02em]">
                    {service.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {service.blurb}
                  </p>
                  <div className="mt-auto flex items-center justify-between pt-5">
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {priceLabel(service)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
                      <span>Pesan</span>
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </span>
                  </div>
                </div>
              </AppLink>
            ))}
          </div>
        </section>

        <section className="bg-[var(--text-primary)] text-[var(--bg)]">
          <div className="shell py-16 md:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--bg)]/60">
                  Alur kerja
                </p>
                <h2 className="display-2 mt-3">Empat langkah, tanpa drama.</h2>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-[var(--bg)]/70">
                Setiap pesanan punya spesifikasi tertulis dan status yang bisa kamu pantau sendiri.
              </p>
            </div>

            <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {WORKFLOW_STEPS.map((step) => (
                <li key={step.num} className="border-t border-[var(--bg)]/25 pt-5">
                  <span className="font-mono text-[11px] tabular-nums text-[var(--bg)]/60">
                    {step.num}
                  </span>
                  <h3 className="mt-4 font-display text-lg font-semibold tracking-[-0.02em]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--bg)]/70">{step.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="shell grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <p className="eyebrow">Kenapa in.torma</p>
            <h2 className="display-2 mt-3">Dibuat untuk jelas, bukan tebak-tebakan.</h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Kami merapikan proses desain dan cetak supaya kamu tahu apa yang dipesan, berapa
              biayanya, dan kapan selesainya.
            </p>
            <AppLink
              href="/kalkulator"
              className="btn btn-outline mt-7"
            >
              <span>Coba kalkulator cetak</span>
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </AppLink>
          </div>

          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-7">
            {REASONS.map((reason, index) => (
              <li key={reason.title} className="grid gap-1.5 py-5 sm:grid-cols-[3rem_1fr] sm:gap-4">
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="font-display text-base font-semibold tracking-[-0.01em]">
                    {reason.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {reason.desc}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {approvedReviews.length > 0 && (
          <section className="border-y border-[var(--border)] bg-[var(--bg-subtle)]">
            <div className="shell py-16 md:py-24">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow">Ulasan</p>
                  <h2 className="display-2 mt-3">Kata mereka yang sudah pesan.</h2>
                </div>
                <div className="flex items-center gap-3">
                  <Stars value={rating} className="size-4" />
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    {rating.toFixed(1)} · {approvedReviews.length} ulasan
                  </span>
                </div>
              </div>

              <div className="mt-10 grid gap-4 md:grid-cols-3">
                {approvedReviews.slice(0, 3).map((review) => (
                  <figure
                    key={review.id}
                    className="flex flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)] p-6"
                  >
                    <Stars value={review.rating} />
                    <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                      &ldquo;{review.comment}&rdquo;
                    </blockquote>
                    <figcaption className="mt-6 border-t border-[var(--border)] pt-4">
                      <p className="font-display text-sm font-semibold">{review.name}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">{review.role}</p>
                    </figcaption>
                  </figure>
                ))}
              </div>

              <AppLink href="/ulasan" className="link-underline mt-8 inline-flex items-center gap-1.5 text-sm font-medium">
                Baca semua ulasan
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>
          </section>
        )}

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
            <h2 className="display-2 mt-3">Bayar sekali, pantau sepanjang produksi.</h2>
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
                <li key={item} className="flex items-start gap-3 text-sm text-[var(--text-secondary)]">
                  <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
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
                href={waHref(settings.waNumber, 'Halo in.torma, saya ingin bertanya tentang pembayaran.')}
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

        <section className="border-t border-[var(--border)]">
          <div className="shell grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-4">
              <p className="eyebrow">FAQ</p>
              <h2 className="display-3 mt-3">Pertanyaan yang sering muncul.</h2>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-[var(--text-secondary)]">
                Belum menemukan jawabannya? Tim kami siap membantu lewat WhatsApp.
              </p>
              <AppLink href="/faq" className="link-underline mt-5 inline-flex items-center gap-1.5 text-sm font-medium">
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
                        className="flex w-full items-start justify-between gap-6 py-5 text-left"
                      >
                        <span className="font-display text-base font-medium tracking-[-0.01em] sm:text-lg">
                          {faq.q}
                        </span>
                        <span
                          aria-hidden="true"
                          className={
                            open
                              ? 'mt-1 inline-flex size-6 shrink-0 rotate-45 items-center justify-center rounded-full border border-[var(--text-primary)] transition-transform duration-200'
                              : 'mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] transition-transform duration-200'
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

        <section className="border-t border-[var(--border)]">
          <div className="shell py-16 text-center md:py-24">
            <p className="eyebrow">Mulai dari sini</p>
            <h2 className="display-2 mx-auto mt-4 max-w-3xl">Punya ide? Kami bantu wujudkan.</h2>
            <p className="lede mx-auto mt-4 max-w-xl">
              Pilih layanan, atur spesifikasi, dan lihat estimasi biaya dalam hitungan menit.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <AppLink href="/order" className="btn btn-primary btn-lg">
                Mulai pesan
                <ArrowRight aria-hidden="true" className="size-4" />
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
