import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowRight, ArrowUpRight, Download, Smartphone, Star } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { priceLabel } from '../../lib/pricing';
import { FAQS } from '../../lib/catalog-data';
import { waHref } from '../../lib/format';
import { MOTION_EASE, setupMotion } from '../../lib/motion';
import { usePWAInstall } from '../../lib/pwa';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { ContextCard } from '../../components/ui/ContextCard';
import { StudioReply } from '../../components/ui/StudioReply';
import { StudioModal } from '../../components/ui/StudioModal';
import { Button } from '../../components/ui/Button';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
import { BcaBankCard } from '../../components/ui/BcaBankCard';
import { GeistCrosshair, GeistFrame, GeistGrid, GeistSection } from '../../components/ui/GeistGrid';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Pilih & atur spesifikasi',
    desc: 'Tentukan layanan desain atau cetak, lalu pilih ukuran, bahan, dan finishing.',
  },
  {
    num: '02',
    title: 'Lihat total otomatis',
    desc: 'Rincian biaya dan estimasi pengerjaan muncul seketika sebelum kamu memesan.',
  },
  {
    num: '03',
    title: 'Bayar & konfirmasi',
    desc: 'Transfer sesuai nominal tagihan, lalu catat konfirmasi lewat halaman lacak atau WhatsApp.',
  },
  {
    num: '04',
    title: 'Lacak & terima hasil',
    desc: 'Pantau progres produksi dengan kode INT dan unduh nota PDF kapan saja.',
  },
] as const;

const HERO_SHOWCASE_IDS = ['logo', 'spanduk-flexi', 'kaos-dtf'] as const;

function HeroBlueprintSvg() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 480 280"
      fill="none"
      className="pointer-events-none absolute inset-0 h-full w-full text-neutral-300/60 dark:text-neutral-800/70"
    >
      <path
        d="M0 70 H480 M0 140 H480 M0 210 H480 M120 0 V280 M240 0 V280 M360 0 V280"
        stroke="currentColor"
        strokeWidth="0.75"
      />
      <path
        data-motion="draw"
        d="M64 216 L64 64 L250 64"
        stroke="#0070f3"
        strokeOpacity="0.45"
        strokeWidth="1.25"
      />
      <path
        data-motion="draw"
        d="M250 64 L416 64 L416 216 L64 216"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1"
      />
      <circle
        data-motion="draw"
        cx="240"
        cy="140"
        r="84"
        stroke="#0070f3"
        strokeOpacity="0.28"
        strokeWidth="1"
        strokeDasharray="4 4"
      />
    </svg>
  );
}

function DisciplineVectorArt({ kind }: { kind: 'design' | 'print' | 'merch' }) {
  if (kind === 'design') {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--bg-subtle)]">
        <svg
          aria-hidden="true"
          viewBox="0 0 460 270"
          fill="none"
          className="relative z-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
        >
          <path
            d="M0 54 H460 M0 108 H460 M0 162 H460 M0 216 H460 M92 0 V270 M184 0 V270 M276 0 V270 M368 0 V270"
            stroke="currentColor"
            className="text-neutral-200 dark:text-neutral-800/80"
            strokeWidth="0.75"
          />
          <path
            data-motion="svg-draw"
            d="M18 30 V18 H30 M430 18 H442 V30 M18 240 V252 H30 M430 252 H442 V240"
            stroke="#0070f3"
            strokeOpacity="0.6"
            strokeWidth="1.2"
          />
          <g transform="translate(36, 52)">
            <path
              d="M12 0 H164 A12 12 0 0 1 176 12 V156 A12 12 0 0 1 164 168 H2 L0 168 V12 A12 12 0 0 1 12 0 Z"
              className="fill-white dark:fill-neutral-950 stroke-neutral-300 dark:stroke-neutral-800"
              strokeWidth="1.2"
            />
            <line
              x1="0"
              y1="26"
              x2="176"
              y2="26"
              className="stroke-neutral-200 dark:stroke-neutral-800"
              strokeWidth="1"
            />
            <rect x="12" y="10" width="22" height="5" rx="1.5" className="fill-neutral-300 dark:fill-neutral-700" />
            <text x="122" y="16" fontSize="8" fontFamily="monospace" className="fill-neutral-500">
              mark.svg
            </text>
            <circle
              cx="66"
              cy="84"
              r="34"
              className="stroke-neutral-200 dark:stroke-neutral-800"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <path
              d="M44 58 H80 A10 10 0 0 1 90 68 V100 A10 10 0 0 1 80 110 H42 V68 A10 10 0 0 1 44 58 Z"
              className="fill-neutral-950 dark:fill-neutral-100 stroke-[#0070f3]"
              strokeWidth="1.4"
            />
            <circle cx="66" cy="84" r="9" className="fill-white dark:fill-neutral-950" />
            <circle cx="66" cy="84" r="3.5" fill="#0070f3" />
            <rect x="39" y="107" width="6" height="6" fill="#0070f3" />
            <line x1="42" y1="52" x2="92" y2="52" stroke="#0070f3" strokeWidth="1" strokeDasharray="2 2" />
            <rect x="64.5" y="49.5" width="5" height="5" fill="#fff" stroke="#0070f3" strokeWidth="1.2" />
            <g transform="translate(116, 48)">
              <path d="M4 0 H40 A4 4 0 0 1 44 4 V14 A4 4 0 0 1 40 18 H0 V4 A4 4 0 0 1 4 0 Z" className="fill-neutral-950 dark:fill-neutral-100" />
              <path d="M4 24 H40 A4 4 0 0 1 44 28 V38 A4 4 0 0 1 40 42 H0 V28 A4 4 0 0 1 4 24 Z" fill="#0070f3" />
              <path d="M4 48 H40 A4 4 0 0 1 44 52 V62 A4 4 0 0 1 40 66 H0 V52 A4 4 0 0 1 4 48 Z" className="fill-neutral-300 dark:fill-neutral-700" />
              <path d="M4 72 H40 A4 4 0 0 1 44 76 V86 A4 4 0 0 1 40 90 H0 V76 A4 4 0 0 1 4 72 Z" className="fill-neutral-200 dark:fill-neutral-800" />
            </g>
            <text x="16" y="148" fontSize="14" fontWeight="700" className="fill-neutral-900 dark:fill-neutral-100">
              Aa
            </text>
            <rect x="42" y="138" width="68" height="4" rx="1" className="fill-neutral-300 dark:fill-neutral-700" />
            <rect x="42" y="146" width="44" height="3" rx="1" className="fill-neutral-200 dark:fill-neutral-800" />
          </g>
          <g transform="translate(232, 46)">
            <path
              d="M10 10 H166 A10 10 0 0 1 176 20 V132 A10 10 0 0 1 166 142 H0 V20 A10 10 0 0 1 10 10 Z"
              className="fill-white dark:fill-neutral-950 stroke-neutral-300 dark:stroke-neutral-800"
              strokeWidth="1.2"
            />
            <path
              d="M18 24 H158 A6 6 0 0 1 164 30 V62 A6 6 0 0 1 158 68 H12 V30 A6 6 0 0 1 18 24 Z"
              className="fill-neutral-950 dark:fill-neutral-900 stroke-neutral-800"
              strokeWidth="1"
            />
            <rect x="22" y="34" width="68" height="6" rx="1" fill="#ffffff" />
            <rect x="22" y="45" width="44" height="4" rx="1" className="fill-neutral-500" />
            <path d="M120 38 H150 A3 3 0 0 1 153 41 V51 A3 3 0 0 1 150 54 H117 V41 A3 3 0 0 1 120 38 Z" fill="#0070f3" />
            <rect x="12" y="78" width="46" height="48" rx="3" className="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-200 dark:stroke-neutral-800" strokeWidth="1" />
            <rect x="65" y="78" width="46" height="48" rx="3" className="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-200 dark:stroke-neutral-800" strokeWidth="1" />
            <rect x="118" y="78" width="46" height="48" rx="3" className="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-200 dark:stroke-neutral-800" strokeWidth="1" />
            <g transform="translate(132, 66)">
              <path
                d="M10 0 H52 A10 10 0 0 1 62 10 V102 A10 10 0 0 1 52 112 H0 V10 A10 10 0 0 1 10 0 Z"
                className="fill-neutral-950 stroke-neutral-700"
                strokeWidth="1.4"
              />
              <rect x="21" y="6" width="20" height="2.5" rx="1" className="fill-neutral-700" />
              <rect x="7" y="16" width="48" height="28" rx="2" fill="#0070f3" fillOpacity="0.9" />
              <rect x="7" y="50" width="22" height="22" rx="2" className="fill-neutral-800" />
              <rect x="33" y="50" width="22" height="22" rx="2" className="fill-neutral-800" />
              <rect x="7" y="78" width="48" height="7" rx="1" className="fill-neutral-800" />
              <path d="M10 92 H52 A3 3 0 0 1 55 95 V101 A3 3 0 0 1 52 104 H7 V95 A3 3 0 0 1 10 92 Z" className="fill-neutral-100" />
            </g>
          </g>
        </svg>
      </div>
    );
  }

  if (kind === 'print') {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--bg-subtle)]">
        <svg
          aria-hidden="true"
          viewBox="0 0 340 245"
          fill="none"
          className="relative z-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
        >
          <path
            d="M0 61 H340 M0 122 H340 M0 183 H340 M85 0 V245 M170 0 V245 M255 0 V245"
            stroke="currentColor"
            className="text-neutral-200 dark:text-neutral-800/80"
            strokeWidth="0.75"
          />
          <g transform="translate(52, 46) rotate(-4)">
            <path
              d="M8 0 H118 A8 8 0 0 1 126 8 V144 A8 8 0 0 1 118 152 H0 V8 A8 8 0 0 1 8 0 Z"
              className="fill-white dark:fill-neutral-950 stroke-neutral-300 dark:stroke-neutral-800"
              strokeWidth="1.2"
            />
            <rect x="12" y="14" width="102" height="56" rx="2" className="fill-neutral-100 dark:fill-neutral-900" />
            <circle cx="42" cy="42" r="13" fill="#0070f3" fillOpacity="0.8" />
            <circle cx="58" cy="42" r="13" className="fill-neutral-900 dark:fill-neutral-100" fillOpacity="0.65" />
            <rect x="12" y="82" width="76" height="5" rx="1" className="fill-neutral-800 dark:fill-neutral-200" />
            <rect x="12" y="94" width="96" height="3.5" rx="1" className="fill-neutral-300 dark:fill-neutral-700" />
            <rect x="12" y="104" width="64" height="3.5" rx="1" className="fill-neutral-300 dark:fill-neutral-700" />
            <rect x="12" y="128" width="22" height="7" fill="#06b6d4" />
            <rect x="38" y="128" width="22" height="7" fill="#f43f5e" />
            <rect x="64" y="128" width="22" height="7" fill="#f59e0b" />
            <rect x="90" y="128" width="22" height="7" className="fill-neutral-900 dark:fill-neutral-200" />
          </g>
          <g transform="translate(132, 68)">
            <path
              d="M10 0 H154 A10 10 0 0 1 164 10 V100 A10 10 0 0 1 154 110 H0 V10 A10 10 0 0 1 10 0 Z"
              className="fill-neutral-950 stroke-neutral-700"
              strokeWidth="1.3"
            />
            <circle cx="12" cy="12" r="3" fill="#d4af37" />
            <circle cx="152" cy="12" r="3" fill="#d4af37" />
            <circle cx="12" cy="98" r="3" fill="#d4af37" />
            <circle cx="152" cy="98" r="3" fill="#d4af37" />
            <rect x="22" y="20" width="120" height="70" rx="2" className="fill-neutral-900 stroke-neutral-800" strokeWidth="1" />
            <rect x="32" y="34" width="66" height="7" rx="1" fill="#ffffff" />
            <rect x="32" y="47" width="90" height="4" rx="1" className="fill-neutral-500" />
            <path d="M35 62 H73 A3 3 0 0 1 76 65 V73 A3 3 0 0 1 73 76 H32 V65 A3 3 0 0 1 35 62 Z" fill="#0070f3" />
            <path d="M0 124 H164 M0 120 V128 M164 120 V128" stroke="#0070f3" strokeWidth="1" />
            <rect x="44" y="116" width="76" height="16" rx="2" className="fill-neutral-950 stroke-neutral-700" strokeWidth="0.9" />
            <text x="82" y="127" textAnchor="middle" fontSize="8.5" fontFamily="monospace" fill="#ededed">
              300 × 100 cm
            </text>
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--bg-subtle)]">
      <svg
        aria-hidden="true"
        viewBox="0 0 340 245"
        fill="none"
        className="relative z-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
      >
        <path
          d="M0 61 H340 M0 122 H340 M0 183 H340 M85 0 V245 M170 0 V245 M255 0 V245"
          stroke="currentColor"
          className="text-neutral-200 dark:text-neutral-800/80"
          strokeWidth="0.75"
        />
        <g transform="translate(36, 52)">
          <path
            d="M42 12 L64 6 C68 14 78 14 82 6 L104 12 L128 38 L112 56 L98 44 V134 H48 V44 L34 56 L18 38 L42 12 Z"
            className="fill-neutral-950 dark:fill-neutral-900 stroke-neutral-600"
            strokeWidth="1.3"
          />
          <path d="M61 44 H85 A4 4 0 0 1 89 48 V76 A4 4 0 0 1 85 80 H57 V48 A4 4 0 0 1 61 44 Z" className="fill-neutral-800 stroke-[#0070f3]" strokeWidth="1" />
          <circle cx="73" cy="58" r="6" fill="#ffffff" />
          <rect x="64" y="69" width="18" height="3" rx="1" fill="#0070f3" />
          <rect x="92" y="116" width="11" height="8" rx="1" className="fill-neutral-700" />
        </g>
        <g transform="translate(174, 46)">
          <polygon points="52,14 98,36 52,58 6,36" className="fill-neutral-200 dark:fill-neutral-800 stroke-neutral-400 dark:stroke-neutral-700" strokeWidth="1.1" />
          <polygon points="6,36 52,58 52,114 6,92" className="fill-white dark:fill-neutral-950 stroke-neutral-400 dark:stroke-neutral-700" strokeWidth="1.1" />
          <polygon points="52,58 98,36 98,92 52,114" className="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-400 dark:stroke-neutral-700" strokeWidth="1.1" />
          <polygon points="38,44 66,30 74,34 46,48" fill="#0070f3" fillOpacity="0.85" />
          <polygon points="62,68 88,56 88,78 62,90" className="fill-neutral-900 dark:fill-neutral-200" fillOpacity="0.85" />
        </g>
        <g transform="translate(210, 148)">
          <path
            d="M12 0 H80 A12 12 0 0 1 92 12 V44 A12 12 0 0 1 80 56 H0 V12 A12 12 0 0 1 12 0 Z"
            className="fill-white dark:fill-neutral-950 stroke-neutral-400 dark:stroke-neutral-600"
            strokeWidth="1.2"
            strokeDasharray="4 2.5"
          />
          <circle cx="26" cy="28" r="13" fill="#0070f3" />
          <path d="M21 28 L25 32 L33 23" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="46" y="19" width="34" height="6" rx="1" className="fill-neutral-900 dark:fill-neutral-100" />
          <rect x="46" y="30" width="24" height="4" rx="1" className="fill-neutral-300 dark:fill-neutral-700" />
        </g>
      </svg>
    </div>
  );
}

const HERO_SHORT_LABELS: Record<string, string> = {
  logo: 'Logo',
  'spanduk-flexi': 'Spanduk',
  'kaos-dtf': 'Kaos DTF',
};

export function HomePage() {
  const { bootstrap } = useApp();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroIdx, setHeroIdx] = useState(0);
  const [appModalOpen, setAppModalOpen] = useState(false);

  const heroArtRef = useRef<HTMLDivElement>(null);

  const { services, settings, reviews } = bootstrap;
  const featuredServices = services.slice(0, 8);

  const showcaseServices = HERO_SHOWCASE_IDS.map((id) =>
    services.find((s) => s.id === id),
  ).filter(Boolean);
  const activeHeroService = showcaseServices[heroIdx] ?? services[0];

  useIsoLayoutEffect(() => {
    setupMotion();
    const el = heroArtRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 8, scale: 0.96 },
      { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: MOTION_EASE, clearProps: 'transform,opacity' },
    );
    return () => {
      tween.kill();
    };
  }, [heroIdx]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* 1. Framed Hero Section */}
        <GeistSection data-motion="hero-section">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Copy Cell */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-10 px-6 py-12 sm:px-10 sm:py-16 lg:border-r lg:border-[var(--border)]">
              <div>
                <p
                  data-motion="hero-item"
                  className="font-mono text-xs text-[var(--text-secondary)]"
                >
                  Studio desain &amp; cetak · Indonesia
                </p>
                <h1
                  data-motion="hero-item"
                  className="mt-4 font-display text-4xl font-semibold tracking-[-0.035em] text-[var(--text-primary)] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.06] [text-wrap:balance]"
                >
                  Ide kamu, dibikin{' '}
                  <span className="text-[#0070f3] dark:text-[#3291ff]">kelihatan.</span>
                </h1>
                <p
                  data-motion="hero-item"
                  className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-[17px]"
                >
                  Desain identitas visual, materi kampanye, dan produksi cetak dalam satu alur
                  terstruktur. Atur spesifikasi, lihat total biaya secara langsung, dan pantau
                  progres produksi tanpa bolak-balik bertanya.
                </p>

                <div data-motion="hero-item" className="mt-8 flex flex-wrap items-center gap-3">
                  <AppLink
                    href="/order"
                    className="comfort-target inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-neutral-950 dark:bg-white px-6 py-3 text-sm font-medium text-white dark:text-black transition-colors duration-150 hover:bg-neutral-800 dark:hover:bg-neutral-200"
                  >
                    <span>Mulai Pesan</span>
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </AppLink>
                  <AppLink
                    href="/download"
                    className="comfort-target inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <Download aria-hidden="true" className="size-4 text-[#0070f3]" />
                    <span>Unduh Aplikasi</span>
                  </AppLink>
                  <AppLink
                    href="/katalog"
                    className="comfort-target inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 decoration-[var(--border-strong)]"
                  >
                    <span>Jelajahi {services.length} Layanan</span>
                  </AppLink>
                </div>
              </div>

              <div
                data-motion="hero-item"
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border)] pt-5 text-xs text-[var(--text-secondary)]"
              >
                <span className="font-mono tabular-nums">{services.length} layanan aktif</span>
                <span aria-hidden="true">·</span>
                <ContextCard
                  triggerLabel="Kalkulasi harga otomatis"
                  eyebrow="Sistem Estimasi Transparan"
                  title="Hitung total seketika sebelum pesan"
                  description="Pilih ukuran cetak per m², jumlah lembar, atau tier paket desain untuk melihat rincian biaya dan tenggat produksi langsung."
                  meta={[
                    { label: 'Model harga', value: 'Paket / Area / Unit' },
                    { label: 'Kode promo', value: 'Diskon instan' },
                  ]}
                  action={{ label: 'Buka Kalkulator Cetak', href: '/kalkulator' }}
                />
                <span aria-hidden="true">·</span>
                <span>Kode pelacakan &amp; nota PDF</span>
              </div>
            </div>

            {/* Right Interactive Service Preview Cell */}
            <div data-motion="hero-art" className="lg:col-span-6 flex flex-col justify-between border-t border-[var(--border)] lg:border-t-0 bg-[var(--bg-subtle)]">
              {activeHeroService && (
                <>
                  {/* Top Switcher Tabs */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)] px-5 py-3">
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      Pratinjau Layanan
                    </span>
                    <div
                      className="flex items-center gap-1 overflow-x-auto"
                      role="tablist"
                      aria-label="Pilih pratinjau layanan"
                    >
                      {showcaseServices.map((svc, idx) => {
                        if (!svc) return null;
                        const shortLabel = HERO_SHORT_LABELS[svc.id] ?? svc.name.split(' ')[0];
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            role="tab"
                            aria-selected={idx === heroIdx}
                            onClick={() => setHeroIdx(idx)}
                            className={`rounded-md whitespace-nowrap shrink-0 px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                              idx === heroIdx
                                ? 'bg-neutral-950 text-white dark:bg-white dark:text-black font-medium'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Vector Blueprint Canvas */}
                  <div className="relative flex min-h-[210px] sm:min-h-[240px] flex-1 flex-col justify-between overflow-hidden px-6 py-5">
                    <HeroBlueprintSvg />

                    <div className="relative z-10 flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
                      <span>
                        {activeHeroService.category === 'design'
                          ? 'Desain & Identitas'
                          : 'Cetak & Produksi'}{' '}
                        · ± {activeHeroService.days} hari
                      </span>
                      <span className="text-[#0070f3] dark:text-[#3291ff]">
                        {activeHeroService.pricing_model === 'area'
                          ? 'Hitung / m²'
                          : activeHeroService.pricing_model === 'per_unit'
                            ? 'Per Unit'
                            : 'Paket'}
                      </span>
                    </div>

                    <div ref={heroArtRef} className="relative z-10 mx-auto my-2 w-full max-w-[196px]">
                      <ServiceIllustration
                        service={activeHeroService}
                        framed={false}
                        className="h-32 sm:h-36 w-full text-[var(--text-primary)]"
                      />
                    </div>

                    <p className="relative z-10 text-center font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
                      {activeHeroService.option_groups
                        .flatMap((g) => g.options.slice(0, 2))
                        .slice(0, 2)
                        .map((opt) => opt.label)
                        .join(' · ')}
                    </p>
                  </div>

                  {/* Bottom Service Info & Quick Order */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--bg)] px-5 py-4">
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)]">
                        {activeHeroService.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-1">
                        {activeHeroService.blurb}
                      </p>
                    </div>
                    <AppLink
                      href={`/order?layanan=${activeHeroService.id}`}
                      className="comfort-target inline-flex w-full sm:w-fit items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#0070f3]/35 bg-[#0070f3]/10 px-3.5 py-2 text-xs font-mono font-semibold tabular-nums text-[#0070f3] dark:text-[#3291ff] hover:bg-[#0070f3] hover:text-white transition-colors"
                    >
                      <span>{priceLabel(activeHeroService)}</span>
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </AppLink>
                  </div>
                </>
              )}
            </div>
          </div>
        </GeistSection>

        {/* 2. Capabilities Bento (Hairline Geist Grid) */}
        <GeistSection subtle>
          <div
            data-motion="reveal"
            className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--border)] bg-[var(--bg)] px-6 py-8 sm:px-10"
          >
            <div>
              <p className="font-mono text-xs text-[var(--text-muted)]">Kapabilitas Studio</p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                Tiga jalur produksi terintegrasi.
              </h2>
            </div>
            <AppLink
              href="/kalkulator"
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-sm font-medium text-[#0070f3] dark:text-[#3291ff] hover:underline underline-offset-4"
            >
              <span>Buka Kalkulator Cetak</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </AppLink>
          </div>

          <GeistGrid colsClass="grid-cols-1 lg:grid-cols-12 border-0" className="border-none">
            <AppLink
              href="/katalog?kategori=design"
              data-bento-card
              className="group lg:col-span-6 flex flex-col bg-[var(--bg)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <div className="h-40 sm:h-48 w-full overflow-hidden border-b border-[var(--border)]">
                <DisciplineVectorArt kind="design" />
              </div>
              <div className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-xs font-medium text-[#0070f3] dark:text-[#3291ff]">
                    01 · Desain &amp; Identitas
                  </span>
                  <ArrowUpRight className="size-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
                </div>
                <h3 className="mt-2 font-display text-lg font-semibold tracking-tight">
                  Identitas Brand, UI Web &amp; Materi Kampanye
                </h3>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)] line-clamp-2">
                  Logo, panduan warna, feed media sosial, fotografi produk, hingga desain landing page.
                </p>
                <p className="mt-4 font-mono text-[11px] text-[var(--text-muted)]">
                  Logo &amp; Brand · UI Web · Feed &amp; Foto
                </p>
              </div>
            </AppLink>

            <AppLink
              href="/katalog?kategori=print"
              data-bento-card
              className="group lg:col-span-3 flex flex-col bg-[var(--bg)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <div className="h-40 sm:h-48 w-full overflow-hidden border-b border-[var(--border)]">
                <DisciplineVectorArt kind="print" />
              </div>
              <div className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    02 · Cetak Presisi
                  </span>
                  <ArrowUpRight className="size-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
                </div>
                <h3 className="mt-2 font-display text-base font-semibold tracking-tight">
                  Spanduk, Poster &amp; Kartu Nama
                </h3>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)] line-clamp-2">
                  Hitung otomatis per m² atau per unit lengkap dengan laminasi.
                </p>
                <p className="mt-4 font-mono text-[11px] text-[var(--text-muted)]">
                  CMYK 300 DPI · Hitung / m² · Laminasi
                </p>
              </div>
            </AppLink>

            <AppLink
              href="/order?layanan=kaos-dtf"
              data-bento-card
              className="group lg:col-span-3 flex flex-col bg-[var(--bg)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <div className="h-40 sm:h-48 w-full overflow-hidden border-b border-[var(--border)]">
                <DisciplineVectorArt kind="merch" />
              </div>
              <div className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
                    03 · Kemasan &amp; Merch
                  </span>
                  <ArrowUpRight className="size-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
                </div>
                <h3 className="mt-2 font-display text-base font-semibold tracking-tight">
                  Label Produk, Vinyl &amp; Kaos DTF
                </h3>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)] line-clamp-2">
                  Potong kiss cut/die cut presisi serta sablon DTF mulai 1 pcs.
                </p>
                <p className="mt-4 font-mono text-[11px] text-[var(--text-muted)]">
                  Kiss Cut · Cotton 24s · DTF 1 Pcs
                </p>
              </div>
            </AppLink>
          </GeistGrid>
        </GeistSection>

        {/* 3. Service Directory & Pricing Table */}
        <GeistSection id="layanan">
          <div
            data-motion="reveal"
            className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--border)] px-6 py-8 sm:px-10"
          >
            <div>
              <p className="font-mono text-xs text-[var(--text-muted)]">Layanan &amp; Harga Awal</p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                Pilih layanan yang kamu butuhkan.
              </h2>
            </div>
            <AppLink
              href="/katalog"
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-sm font-medium text-[var(--text-secondary)] hover:text-[#0070f3]"
            >
              <span>Lihat semua {services.length} layanan</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </AppLink>
          </div>

          <div
            data-motion="stagger"
            className="divide-y divide-[var(--border)]"
          >
            {featuredServices.map((svc) => (
              <AppLink
                key={svc.id}
                href={`/order?layanan=${svc.id}`}
                className="group flex flex-col gap-2.5 px-6 py-4 transition-colors hover:bg-[var(--surface-hover)] sm:flex-row sm:items-center sm:justify-between sm:px-10"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="hidden sm:flex size-10 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-1.5">
                    <ServiceIllustration
                      service={svc}
                      framed={false}
                      className="size-full text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {svc.category === 'design'
                        ? 'Desain'
                        : svc.category === 'print'
                          ? 'Cetak & Produksi'
                          : 'Konsultasi'}{' '}
                      · ± {svc.days} hari
                    </p>
                    <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--text-primary)] group-hover:text-[#0070f3] transition-colors">
                      {svc.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] truncate max-w-2xl">
                      {svc.blurb}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-6 sm:justify-end shrink-0">
                  <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {priceLabel(svc)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] group-hover:text-[#0070f3]">
                    <span>Pesan</span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </span>
                </div>
              </AppLink>
            ))}
          </div>
        </GeistSection>

        {/* 4. Transparent Workflow */}
        <GeistSection subtle>
          <div data-motion="reveal" className="border-b border-[var(--border)] bg-[var(--bg)] px-6 py-8 sm:px-10">
            <p className="font-mono text-xs text-[var(--text-muted)]">Alur Pemesanan</p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
              Jelas dari spesifikasi sampai serah terima.
            </h2>
          </div>

          <GeistGrid colsClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" className="border-0">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.num}
                data-motion="stagger"
                className="bg-[var(--bg)] p-6 sm:p-7 flex flex-col justify-between gap-6"
              >
                <span className="font-mono text-xs font-semibold text-[#0070f3] dark:text-[#3291ff]">
                  {step.num}
                </span>
                <div>
                  <h3 className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {step.desc}
                  </p>
                </div>
              </div>
            ))}
          </GeistGrid>
        </GeistSection>

        {/* 5. Payment & Verified Client Reviews */}
        <GeistSection id="pembayaran">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Bank Transfer Column */}
            <div
              data-motion="reveal"
              className="lg:col-span-5 space-y-5 p-6 sm:p-10 lg:border-r lg:border-[var(--border)]"
            >
              <div>
                <p className="font-mono text-xs text-[var(--text-muted)]">Pembayaran Langsung</p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em]">
                  Transfer bank, terverifikasi.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {settings.note}
                </p>
                <div className="mt-3 text-xs text-[var(--text-secondary)]">
                  <ContextCard
                    triggerLabel="Kode Bank 014 · Cara verifikasi"
                    eyebrow="Transfer BCA & QRIS"
                    title="Verifikasi transfer tanpa menunggu lama"
                    description="Klik atau ketuk kartu BCA di bawah untuk membalik sisi belakang, menyalin nomor rekening, atau langsung membuka konfirmasi di halaman Lacak."
                    meta={[
                      { label: 'Bank Tujuan', value: settings.bankName },
                      { label: 'Atas Nama', value: settings.bankHolder },
                      { label: 'Kanal Alternatif', value: 'QRIS & Tunai Studio' },
                    ]}
                    action={{ label: 'Buka Halaman Lacak', href: '/lacak' }}
                  />
                </div>
              </div>

              <BcaBankCard
                bankName={settings.bankName}
                bankAccount={settings.bankAccount}
                bankHolder={settings.bankHolder}
              />
            </div>

            {/* Client Reviews Column */}
            <div className="lg:col-span-7 flex flex-col border-t border-[var(--border)] lg:border-t-0">
              <div data-motion="reveal" className="border-b border-[var(--border)] p-6 sm:px-10 sm:py-8">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[var(--text-muted)]">Ulasan Klien Terverifikasi</p>
                    <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em]">
                      Pengalaman dari proyek nyata.
                    </h2>
                  </div>
                  <AppLink
                    href="/ulasan"
                    className="comfort-target inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <span>Lihat semua ulasan</span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                </div>
              </div>

              <div data-motion="stagger" className="divide-y divide-[var(--border)] flex-1">
                {reviews.slice(0, 3).map((rev) => (
                  <article key={rev.id} className="p-6 sm:px-10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-1 text-amber-500"
                        aria-label={`${rev.rating} dari 5 bintang`}
                      >
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="size-3.5 fill-current" aria-hidden="true" />
                        ))}
                      </div>
                      {rev.order_code && (
                        <span className="font-mono text-xs text-[var(--text-muted)]">{rev.order_code}</span>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                      “{rev.comment}”
                    </p>
                    <StudioReply reply={rev.reply} repliedAt={rev.replied_at} />
                    <p className="text-xs text-[var(--text-muted)]">
                      <span className="font-medium text-[var(--text-primary)]">
                        {rev.name}
                      </span>
                      {' · '}
                      <span>{rev.role}</span>
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </GeistSection>

        {/* 6. Aplikasi in.torma (PWA Download CTA + Pop-up) */}
        <GeistSection subtle>
          <div
            data-motion="reveal"
            className="flex flex-col gap-5 p-6 sm:p-10 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <img
                src="/icon.svg"
                alt="Ikon Aplikasi in.torma"
                className="size-12 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)]"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <BrandLogo className="h-4 w-auto" />
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    · Android · iOS · Desktop
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  Pasang aplikasi in.torma langsung di layar utama perangkatmu.
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Lacak pesanan, hitung kalkulator cetak, dan buka nota A4 lebih cepat tanpa perlu toko aplikasi.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <AppLink
                href="/download"
                className="comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[#0070f3] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#005cc5] transition-colors"
              >
                <Download aria-hidden="true" className="size-3.5" />
                <span>Halaman Unduh App</span>
              </AppLink>
              <button
                type="button"
                onClick={() => setAppModalOpen(true)}
                className="comfort-target inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
              >
                <Smartphone aria-hidden="true" className="size-3.5" />
                <span>Panduan Pop-up</span>
              </button>
            </div>
          </div>
        </GeistSection>

        {/* 7. Concise FAQ & Bottom CTA */}
        <section className="border-b border-[var(--border)]">
          <GeistFrame>
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div data-motion="reveal" className="lg:col-span-5 space-y-3 p-6 sm:p-10 lg:border-r lg:border-[var(--border)]">
                <p className="font-mono text-xs text-[var(--text-muted)]">Pertanyaan Umum</p>
                <h2 className="font-display text-2xl font-semibold tracking-[-0.025em]">
                  Hal yang sering ditanyakan.
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Masih ragu soal format file atau spesifikasi bahan? Konsultasikan langsung lewat
                  WhatsApp studio.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <AppLink
                    href="/order"
                    className="comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-neutral-950 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
                  >
                    Mulai Pesan
                  </AppLink>
                  <a
                    href={waHref(
                      settings.waNumber,
                      'Halo in.torma, saya ingin tanya mengenai spesifikasi desain atau cetak.',
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    Chat WhatsApp
                  </a>
                </div>
              </div>

              <div
                data-motion="reveal"
                className="lg:col-span-7 divide-y divide-[var(--border)] border-t border-[var(--border)] lg:border-t-0"
              >
                {FAQS.slice(0, 5).map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                      >
                        <span>{item.q}</span>
                        <span className="font-mono text-[var(--text-muted)] shrink-0">
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>
                      {isOpen && (
                        <div className="px-6 pb-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <GeistCrosshair position="bottom-left" />
            <GeistCrosshair position="bottom-right" />
          </GeistFrame>
        </section>
      </main>

      <StudioModal
        open={appModalOpen}
        onClose={() => setAppModalOpen(false)}
        eyebrow="Aplikasi Web Progresif (PWA)"
        title="Pasang Aplikasi in.torma"
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setAppModalOpen(false)}>
              Tutup
            </Button>
            {isInstallable ? (
              <Button
                size="sm"
                onClick={async () => {
                  const ok = await install();
                  if (ok) setAppModalOpen(false);
                }}
              >
                <Download className="size-3.5" />
                <span>Pasang Sekarang</span>
              </Button>
            ) : (
              <AppLink
                href="/download"
                onClick={() => setAppModalOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0070f3] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#005cc5] transition-colors"
              >
                <span>Buka Halaman Unduh</span>
                <ArrowRight className="size-3.5" />
              </AppLink>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <img
              src="/icon.svg"
              alt="Ikon in.torma"
              className="size-11 shrink-0 rounded-md border border-[var(--border)]"
            />
            <div>
              <BrandLogo className="h-4 w-auto" />
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {isInstalled ? 'Sudah terpasang di perangkat ini' : 'Akses instan tanpa APK atau App Store'}
              </p>
            </div>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>1. Android Chrome: Ketuk ikon Install atau menu titik tiga → Tambahkan ke Layar Utama.</li>
            <li>2. iPhone Safari: Ketuk ikon Bagikan (Share) → Tambah ke Layar Utama.</li>
            <li>3. Desktop Chrome/Edge: Klik ikon Install di bilah alamat atau buka halaman Unduh.</li>
          </ul>
        </div>
      </StudioModal>

      <Footer />
    </div>
  );
}
