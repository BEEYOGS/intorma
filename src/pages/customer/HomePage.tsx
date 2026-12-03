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
import { StudioModal } from '../../components/ui/StudioModal';
import { Button } from '../../components/ui/Button';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
import { BcaBankCard } from '../../components/ui/BcaBankCard';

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
      className="pointer-events-none absolute inset-0 h-full w-full text-zinc-400/35 dark:text-zinc-700/50"
    >
      {/* Fine grid */}
      <path
        d="M0 70 H480 M0 140 H480 M0 210 H480 M120 0 V280 M240 0 V280 M360 0 V280"
        stroke="currentColor"
        strokeWidth="0.75"
      />
      {/* Animated vector blueprint paths */}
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
        strokeOpacity="0.45"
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
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-50 dark:bg-[#0b0b0e]">
        <svg
          aria-hidden="true"
          viewBox="0 0 460 270"
          fill="none"
          className="relative z-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
        >
          {/* Architectural Geist hairline grid */}
          <path
            d="M0 54 H460 M0 108 H460 M0 162 H460 M0 216 H460 M92 0 V270 M184 0 V270 M276 0 V270 M368 0 V270"
            stroke="currentColor"
            className="text-zinc-200/80 dark:text-zinc-800/80"
            strokeWidth="0.75"
          />
          {/* Corner crop marks */}
          <path
            data-motion="svg-draw"
            d="M18 30 V18 H30 M430 18 H442 V30 M18 240 V252 H30 M430 252 H442 V240"
            stroke="#0070f3"
            strokeOpacity="0.6"
            strokeWidth="1.2"
          />

          {/* Left Artboard: in.torma Corner Spec & Brand Mark */}
          <g transform="translate(36, 52)">
            {/* Sharp bottom-left artboard frame */}
            <path
              d="M12 0 H164 A12 12 0 0 1 176 12 V156 A12 12 0 0 1 164 168 H2 L0 168 V12 A12 12 0 0 1 12 0 Z"
              className="fill-white dark:fill-zinc-950 stroke-zinc-300 dark:stroke-zinc-800"
              strokeWidth="1.2"
            />
            {/* Minimal hairline top bar */}
            <line
              x1="0"
              y1="26"
              x2="176"
              y2="26"
              className="stroke-zinc-200 dark:stroke-zinc-800"
              strokeWidth="1"
            />
            <rect x="12" y="10" width="22" height="5" rx="1.5" className="fill-zinc-300 dark:fill-zinc-700" />
            <text
              x="122"
              y="16"
              fontSize="8"
              fontFamily="monospace"
              className="fill-zinc-500"
            >
              mark.svg
            </text>

            {/* Geometric in.torma Mark + Corner Handles */}
            <circle
              cx="66"
              cy="84"
              r="34"
              className="stroke-zinc-200 dark:stroke-zinc-800"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <path
              d="M44 58 H80 A10 10 0 0 1 90 68 V100 A10 10 0 0 1 80 110 H42 V68 A10 10 0 0 1 44 58 Z"
              className="fill-zinc-950 dark:fill-zinc-100 stroke-[#0070f3]"
              strokeWidth="1.4"
            />
            <circle cx="66" cy="84" r="9" className="fill-white dark:fill-zinc-950" />
            <circle cx="66" cy="84" r="3.5" fill="#0070f3" />
            {/* Sharp bottom-left corner callout highlight */}
            <rect x="39" y="107" width="6" height="6" fill="#0070f3" />
            <line x1="42" y1="52" x2="92" y2="52" stroke="#0070f3" strokeWidth="1" strokeDasharray="2 2" />
            <rect x="64.5" y="49.5" width="5" height="5" fill="#fff" stroke="#0070f3" strokeWidth="1.2" />

            {/* Monochrome + Accent Swatch Strip */}
            <g transform="translate(116, 48)">
              <path d="M4 0 H40 A4 4 0 0 1 44 4 V14 A4 4 0 0 1 40 18 H0 V4 A4 4 0 0 1 4 0 Z" className="fill-zinc-950 dark:fill-zinc-100" />
              <path d="M4 24 H40 A4 4 0 0 1 44 28 V38 A4 4 0 0 1 40 42 H0 V28 A4 4 0 0 1 4 24 Z" fill="#0070f3" />
              <path d="M4 48 H40 A4 4 0 0 1 44 52 V62 A4 4 0 0 1 40 66 H0 V52 A4 4 0 0 1 4 48 Z" className="fill-zinc-300 dark:fill-zinc-700" />
              <path d="M4 72 H40 A4 4 0 0 1 44 76 V86 A4 4 0 0 1 40 90 H0 V76 A4 4 0 0 1 4 72 Z" className="fill-zinc-200 dark:fill-zinc-800" />
            </g>

            {/* Typography spec bar */}
            <text
              x="16"
              y="148"
              fontSize="14"
              fontWeight="700"
              className="fill-zinc-900 dark:fill-zinc-100"
            >
              Aa
            </text>
            <rect x="42" y="138" width="68" height="4" rx="1" className="fill-zinc-300 dark:fill-zinc-700" />
            <rect x="42" y="146" width="44" height="3" rx="1" className="fill-zinc-200 dark:fill-zinc-800" />
          </g>

          {/* Right Artboard: Geist Web Wireframe + Mobile Frame */}
          <g transform="translate(232, 46)">
            <path
              d="M10 10 H166 A10 10 0 0 1 176 20 V132 A10 10 0 0 1 166 142 H0 V20 A10 10 0 0 1 10 10 Z"
              className="fill-white dark:fill-zinc-950 stroke-zinc-300 dark:stroke-zinc-800"
              strokeWidth="1.2"
            />
            {/* Crisp monochrome wireframe block */}
            <path
              d="M18 24 H158 A6 6 0 0 1 164 30 V62 A6 6 0 0 1 158 68 H12 V30 A6 6 0 0 1 18 24 Z"
              className="fill-zinc-950 dark:fill-zinc-900 stroke-zinc-800"
              strokeWidth="1"
            />
            <rect x="22" y="34" width="68" height="6" rx="1" fill="#ffffff" />
            <rect x="22" y="45" width="44" height="4" rx="1" className="fill-zinc-500" />
            <path d="M120 38 H150 A3 3 0 0 1 153 41 V51 A3 3 0 0 1 150 54 H117 V41 A3 3 0 0 1 120 38 Z" fill="#0070f3" />

            {/* Bento grid slots */}
            <rect x="12" y="78" width="46" height="48" rx="3" className="fill-zinc-100 dark:fill-zinc-900 stroke-zinc-200 dark:stroke-zinc-800" strokeWidth="1" />
            <rect x="65" y="78" width="46" height="48" rx="3" className="fill-zinc-100 dark:fill-zinc-900 stroke-zinc-200 dark:stroke-zinc-800" strokeWidth="1" />
            <rect x="118" y="78" width="46" height="48" rx="3" className="fill-zinc-100 dark:fill-zinc-900 stroke-zinc-200 dark:stroke-zinc-800" strokeWidth="1" />

            {/* Overlapping Mobile Frame with sharp bottom-left corner */}
            <g transform="translate(132, 66)">
              <path
                d="M10 0 H52 A10 10 0 0 1 62 10 V102 A10 10 0 0 1 52 112 H0 V10 A10 10 0 0 1 10 0 Z"
                className="fill-zinc-950 stroke-zinc-700"
                strokeWidth="1.4"
              />
              <rect x="21" y="6" width="20" height="2.5" rx="1" className="fill-zinc-700" />
              <rect x="7" y="16" width="48" height="28" rx="2" fill="#0070f3" fillOpacity="0.9" />
              <rect x="7" y="50" width="22" height="22" rx="2" className="fill-zinc-800" />
              <rect x="33" y="50" width="22" height="22" rx="2" className="fill-zinc-800" />
              <rect x="7" y="78" width="48" height="7" rx="1" className="fill-zinc-800" />
              <path d="M10 92 H52 A3 3 0 0 1 55 95 V101 A3 3 0 0 1 52 104 H7 V95 A3 3 0 0 1 10 92 Z" className="fill-zinc-100" />
            </g>
          </g>
        </svg>
      </div>
    );
  }

  if (kind === 'print') {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-50 dark:bg-[#0b0b0e]">
        <svg
          aria-hidden="true"
          viewBox="0 0 340 245"
          fill="none"
          className="relative z-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
        >
          <path
            d="M0 61 H340 M0 122 H340 M0 183 H340 M85 0 V245 M170 0 V245 M255 0 V245"
            stroke="currentColor"
            className="text-zinc-200/80 dark:text-zinc-800/80"
            strokeWidth="0.75"
          />

          {/* Back Art Carton Sheet with in.torma corner */}
          <g transform="translate(52, 46) rotate(-4)">
            <path
              d="M8 0 H118 A8 8 0 0 1 126 8 V144 A8 8 0 0 1 118 152 H0 V8 A8 8 0 0 1 8 0 Z"
              className="fill-white dark:fill-zinc-950 stroke-zinc-300 dark:stroke-zinc-800"
              strokeWidth="1.2"
            />
            <rect x="12" y="14" width="102" height="56" rx="2" className="fill-zinc-100 dark:fill-zinc-900" />
            <circle cx="42" cy="42" r="13" fill="#0070f3" fillOpacity="0.8" />
            <circle cx="58" cy="42" r="13" className="fill-zinc-900 dark:fill-zinc-100" fillOpacity="0.65" />
            <rect x="12" y="82" width="76" height="5" rx="1" className="fill-zinc-800 dark:fill-zinc-200" />
            <rect x="12" y="94" width="96" height="3.5" rx="1" className="fill-zinc-300 dark:fill-zinc-700" />
            <rect x="12" y="104" width="64" height="3.5" rx="1" className="fill-zinc-300 dark:fill-zinc-700" />
            {/* CMYK calibration strip */}
            <rect x="12" y="128" width="22" height="7" fill="#06b6d4" />
            <rect x="38" y="128" width="22" height="7" fill="#f43f5e" />
            <rect x="64" y="128" width="22" height="7" fill="#f59e0b" />
            <rect x="90" y="128" width="22" height="7" className="fill-zinc-900 dark:fill-zinc-200" />
          </g>

          {/* Foreground Wide-format Flexi Banner Frame */}
          <g transform="translate(132, 68)">
            <path
              d="M10 0 H154 A10 10 0 0 1 164 10 V100 A10 10 0 0 1 154 110 H0 V10 A10 10 0 0 1 10 0 Z"
              className="fill-zinc-950 stroke-zinc-700"
              strokeWidth="1.3"
            />
            {/* Brass eyelets */}
            <circle cx="12" cy="12" r="3" fill="#d4af37" />
            <circle cx="152" cy="12" r="3" fill="#d4af37" />
            <circle cx="12" cy="98" r="3" fill="#d4af37" />
            <circle cx="152" cy="98" r="3" fill="#d4af37" />

            {/* Crisp layout preview inside banner */}
            <rect x="22" y="20" width="120" height="70" rx="2" className="fill-zinc-900 stroke-zinc-800" strokeWidth="1" />
            <rect x="32" y="34" width="66" height="7" rx="1" fill="#ffffff" />
            <rect x="32" y="47" width="90" height="4" rx="1" className="fill-zinc-500" />
            <path d="M35 62 H73 A3 3 0 0 1 76 65 V73 A3 3 0 0 1 73 76 H32 V65 A3 3 0 0 1 35 62 Z" fill="#0070f3" />

            {/* Dimension callout line */}
            <path d="M0 124 H164 M0 120 V128 M164 120 V128" stroke="#0070f3" strokeWidth="1" />
            <rect x="44" y="116" width="76" height="16" rx="2" className="fill-zinc-950 stroke-zinc-700" strokeWidth="0.9" />
            <text
              x="82"
              y="127"
              textAnchor="middle"
              fontSize="8.5"
              fontFamily="monospace"
              fill="#e4e4e7"
            >
              300 × 100 cm
            </text>
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-zinc-50 dark:bg-[#0b0b0e]">
      <svg
        aria-hidden="true"
        viewBox="0 0 340 245"
        fill="none"
        className="relative z-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
      >
        <path
          d="M0 61 H340 M0 122 H340 M0 183 H340 M85 0 V245 M170 0 V245 M255 0 V245"
          stroke="currentColor"
          className="text-zinc-200/80 dark:text-zinc-800/80"
          strokeWidth="0.75"
        />

        {/* DTF T-Shirt Technical Flat Drawing */}
        <g transform="translate(36, 52)">
          <path
            d="M42 12 L64 6 C68 14 78 14 82 6 L104 12 L128 38 L112 56 L98 44 V134 H48 V44 L34 56 L18 38 L42 12 Z"
            className="fill-zinc-950 dark:fill-zinc-900 stroke-zinc-600 dark:stroke-zinc-600"
            strokeWidth="1.3"
          />
          {/* Clean DTF chest print */}
          <path d="M61 44 H85 A4 4 0 0 1 89 48 V76 A4 4 0 0 1 85 80 H57 V48 A4 4 0 0 1 61 44 Z" className="fill-zinc-800 stroke-[#0070f3]" strokeWidth="1" />
          <circle cx="73" cy="58" r="6" fill="#ffffff" />
          <rect x="64" y="69" width="18" height="3" rx="1" fill="#0070f3" />
          {/* Hem spec label */}
          <rect x="92" y="116" width="11" height="8" rx="1" className="fill-zinc-700" />
        </g>

        {/* Isometric Packaging Dihedral Box */}
        <g transform="translate(174, 46)">
          <polygon
            points="52,14 98,36 52,58 6,36"
            className="fill-zinc-200 dark:fill-zinc-800 stroke-zinc-400 dark:stroke-zinc-700"
            strokeWidth="1.1"
          />
          <polygon
            points="6,36 52,58 52,114 6,92"
            className="fill-white dark:fill-zinc-950 stroke-zinc-400 dark:stroke-zinc-700"
            strokeWidth="1.1"
          />
          <polygon
            points="52,58 98,36 98,92 52,114"
            className="fill-zinc-100 dark:fill-zinc-900 stroke-zinc-400 dark:stroke-zinc-700"
            strokeWidth="1.1"
          />
          {/* Seal tape & label */}
          <polygon points="38,44 66,30 74,34 46,48" fill="#0070f3" fillOpacity="0.85" />
          <polygon points="62,68 88,56 88,78 62,90" className="fill-zinc-900 dark:fill-zinc-200" fillOpacity="0.85" />
        </g>

        {/* Kiss-cut Vinyl Sticker with in.torma corner silhouette */}
        <g transform="translate(210, 148)">
          <path
            d="M12 0 H80 A12 12 0 0 1 92 12 V44 A12 12 0 0 1 80 56 H0 V12 A12 12 0 0 1 12 0 Z"
            className="fill-white dark:fill-zinc-950 stroke-zinc-400 dark:stroke-zinc-600"
            strokeWidth="1.2"
            strokeDasharray="4 2.5"
          />
          <circle cx="26" cy="28" r="13" fill="#0070f3" />
          <path d="M21 28 L25 32 L33 23" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="46" y="19" width="34" height="6" rx="1" className="fill-zinc-900 dark:fill-zinc-100" />
          <rect x="46" y="30" width="24" height="4" rx="1" className="fill-zinc-300 dark:fill-zinc-700" />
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
    <div className="min-h-dvh flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50">
      <Header />

      <main id="konten" className="flex-1">
        {/* 1. Hero Section */}
        <section
          data-motion="hero-section"
          className="border-b border-zinc-200 dark:border-zinc-800/80"
        >
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between gap-8">
                <div>
                  <p
                    data-motion="hero-item"
                    className="font-mono text-xs text-zinc-500 dark:text-zinc-400"
                  >
                    Studio desain &amp; cetak · Indonesia
                  </p>
                  <h1
                    data-motion="hero-item"
                    className="mt-4 font-display text-4xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08] [text-wrap:balance]"
                  >
                    Ide kamu, dibikin{' '}
                    <span className="text-[#0070f3] dark:text-[#3291ff]">kelihatan.</span>
                  </h1>
                  <p
                    data-motion="hero-item"
                    className="mt-5 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-lg"
                  >
                    Desain identitas visual, materi kampanye, dan produksi cetak dalam satu alur
                    terstruktur. Atur spesifikasi, lihat total biaya secara langsung, dan pantau
                    progres produksi tanpa bolak-balik bertanya.
                  </p>

                  <div data-motion="hero-item" className="mt-8 flex flex-wrap items-center gap-3">
                    <AppLink
                      href="/order"
                      className="intorma-pill comfort-target inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 bg-[#0070f3] px-6 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#005cc5] dark:hover:bg-[#3291ff]"
                    >
                      <span>Mulai Pesan</span>
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </AppLink>
                    <AppLink
                      href="/download"
                      className="intorma-pill comfort-target inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                    >
                      <Download aria-hidden="true" className="size-4 text-[#0070f3]" />
                      <span>Unduh Aplikasi</span>
                    </AppLink>
                    <AppLink
                      href="/katalog"
                      className="comfort-target inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 underline underline-offset-4 decoration-zinc-300 dark:decoration-zinc-700"
                    >
                      <span>Jelajahi {services.length} Layanan</span>
                    </AppLink>
                  </div>
                </div>

                <div
                  data-motion="hero-item"
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-zinc-200 dark:border-zinc-800/80 pt-5 text-xs text-zinc-500 dark:text-zinc-400"
                >
                  <span>{services.length} layanan aktif</span>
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

              {/* Hero Compact Interactive GSAP Showcase Card */}
              <div data-motion="hero-art" className="lg:col-span-6 flex">
                {activeHeroService && (
                  <div className="intorma-card flex w-full flex-col justify-between overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm">
                    {/* Top Switcher Tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 px-4 py-2">
                      <span className="font-mono text-[11px] text-zinc-500">
                        Pratinjau Layanan
                      </span>
                      <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Pilih pratinjau layanan">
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
                              className={`intorma-pill whitespace-nowrap shrink-0 px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                                idx === heroIdx
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-medium'
                                  : 'text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
                              }`}
                            >
                              {shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Compact SVG Canvas */}
                    <div className="relative flex min-h-[185px] sm:min-h-[205px] flex-1 flex-col justify-between overflow-hidden bg-zinc-50 dark:bg-[#0b0b0e] px-5 py-4">
                      <HeroBlueprintSvg />

                      {/* Quiet Top Spec Row (Zero-pill) */}
                      <div className="relative z-10 flex items-center justify-between gap-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span>
                          {activeHeroService.category === 'design'
                            ? 'Desain & Identitas'
                            : 'Cetak & Produksi'}{' '}
                          · ± {activeHeroService.days} hari
                        </span>
                        <span className="text-[#0070f3] dark:text-sky-400">
                          {activeHeroService.pricing_model === 'area'
                            ? 'Hitung / m²'
                            : activeHeroService.pricing_model === 'per_unit'
                              ? 'Per Unit'
                              : 'Paket'}
                        </span>
                      </div>

                      {/* Vector Illustration with GSAP tab switch choreography */}
                      <div ref={heroArtRef} className="relative z-10 mx-auto my-1 w-full max-w-[190px]">
                        <ServiceIllustration
                          service={activeHeroService}
                          framed={false}
                          className="h-28 sm:h-32 w-full text-zinc-800 dark:text-zinc-100"
                        />
                      </div>

                      {/* Quiet Inline Option Summary */}
                      <p className="relative z-10 text-center font-mono text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                        {activeHeroService.option_groups
                          .flatMap((g) => g.options.slice(0, 2))
                          .slice(0, 3)
                          .map((opt) => opt.label)
                          .join(' · ')}
                      </p>
                    </div>

                    {/* Compact Bottom Info & Order Link */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 px-4 py-3.5 sm:px-5">
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                          {activeHeroService.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400 line-clamp-1">
                          {activeHeroService.blurb}
                        </p>
                      </div>
                      <AppLink
                        href={`/order?layanan=${activeHeroService.id}`}
                        className="intorma-pill comfort-target inline-flex w-full sm:w-fit items-center justify-center gap-1.5 whitespace-nowrap shrink-0 border border-[#0070f3]/35 bg-[#0070f3]/10 px-3.5 py-2 text-xs font-mono font-semibold text-[#0070f3] dark:text-sky-300 hover:bg-[#0070f3] hover:text-white transition-colors"
                      >
                        <span>{priceLabel(activeHeroService)}</span>
                        <ArrowUpRight aria-hidden="true" className="size-3.5" />
                      </AppLink>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2. Asymmetric Discipline SVG Showcase */}
        <section className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
            <div
              data-motion="reveal"
              className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"
            >
              <div>
                <p className="font-mono text-xs text-zinc-500">Kapabilitas Studio</p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                  Tiga jalur produksi terintegrasi.
                </h2>
              </div>
              <AppLink
                href="/kalkulator"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0070f3] hover:underline underline-offset-4"
              >
                <span>Buka Kalkulator Cetak</span>
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </AppLink>
            </div>

            <div data-motion="stagger" className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
              <AppLink
                href="/katalog?kategori=design"
                data-bento-card
                className="intorma-card group lg:col-span-6 overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 transition-colors hover:border-zinc-400 dark:hover:border-zinc-600"
              >
                <div className="h-36 sm:h-44 w-full overflow-hidden border-b border-zinc-200 dark:border-zinc-800">
                  <DisciplineVectorArt kind="design" />
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono text-[11px] font-medium text-[#0070f3]">
                      01 · Desain &amp; Identitas
                    </span>
                    <ArrowUpRight className="size-4 text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-100 transition-colors" />
                  </div>
                  <h3 className="mt-1.5 font-display text-base sm:text-lg font-semibold">
                    Identitas Brand, UI Web &amp; Materi Kampanye
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">
                    Logo, panduan warna, feed media sosial, fotografi produk, hingga desain landing page.
                  </p>
                  <p className="mt-3 font-mono text-[11px] text-zinc-500">
                    Logo &amp; Brand · UI Web · Feed &amp; Foto
                  </p>
                </div>
              </AppLink>

              <AppLink
                href="/katalog?kategori=print"
                data-bento-card
                className="intorma-card group lg:col-span-3 overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 transition-colors hover:border-zinc-400 dark:hover:border-zinc-600"
              >
                <div className="h-36 sm:h-44 w-full overflow-hidden border-b border-zinc-200 dark:border-zinc-800">
                  <DisciplineVectorArt kind="print" />
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      02 · Cetak Presisi
                    </span>
                    <ArrowUpRight className="size-4 text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-100 transition-colors" />
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-semibold">
                    Spanduk, Poster &amp; Kartu Nama
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">
                    Hitung otomatis per m² atau per unit lengkap dengan laminasi.
                  </p>
                  <p className="mt-3 font-mono text-[11px] text-zinc-500">
                    CMYK 300 DPI · Hitung / m² · Laminasi
                  </p>
                </div>
              </AppLink>

              <AppLink
                href="/order?layanan=kaos-dtf"
                data-bento-card
                className="intorma-card group lg:col-span-3 overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 transition-colors hover:border-zinc-400 dark:hover:border-zinc-600"
              >
                <div className="h-36 sm:h-44 w-full overflow-hidden border-b border-zinc-200 dark:border-zinc-800">
                  <DisciplineVectorArt kind="merch" />
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                      03 · Kemasan &amp; Merch
                    </span>
                    <ArrowUpRight className="size-4 text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-100 transition-colors" />
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-semibold">
                    Label Produk, Vinyl &amp; Kaos DTF
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">
                    Potong kiss cut/die cut presisi serta sablon DTF mulai 1 pcs.
                  </p>
                  <p className="mt-3 font-mono text-[11px] text-zinc-500">
                    Kiss Cut · Cotton 24s · DTF 1 Pcs
                  </p>
                </div>
              </AppLink>
            </div>
          </div>
        </section>

        {/* 3. Service Directory & Pricing Table */}
        <section id="layanan" className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
            <div
              data-motion="reveal"
              className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
            >
              <div>
                <p className="font-mono text-xs text-zinc-500">Layanan &amp; Harga Awal</p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                  Pilih layanan yang kamu butuhkan.
                </h2>
              </div>
              <AppLink
                href="/katalog"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:text-[#0070f3]"
              >
                <span>Lihat semua {services.length} layanan</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>

            <div
              data-motion="stagger"
              className="intorma-card mt-8 overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 divide-y divide-zinc-200 dark:divide-zinc-800"
            >
              {featuredServices.map((svc) => {
                const frameClass =
                  svc.category === 'design'
                    ? 'border-sky-500/20 bg-sky-500/5 dark:bg-sky-500/10'
                    : svc.category === 'print'
                      ? 'border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900';
                return (
                  <AppLink
                    key={svc.id}
                    href={`/order?layanan=${svc.id}`}
                    className="group flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`intorma-frame hidden sm:flex size-10 shrink-0 items-center justify-center border p-1.5 ${frameClass}`}
                      >
                        <ServiceIllustration
                          service={svc}
                          framed={false}
                          className="size-full text-zinc-700 dark:text-zinc-200"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] text-zinc-500">
                          {svc.category === 'design'
                            ? 'Desain'
                            : svc.category === 'print'
                              ? 'Cetak & Produksi'
                              : 'Konsultasi'}{' '}
                          · ± {svc.days} hari
                        </p>
                        <h3 className="font-display text-sm sm:text-base font-semibold text-zinc-950 dark:text-zinc-50 group-hover:text-[#0070f3] transition-colors">
                          {svc.name}
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 truncate max-w-2xl">
                          {svc.blurb}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-5 sm:justify-end shrink-0">
                      <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {priceLabel(svc)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 group-hover:text-[#0070f3]">
                        <span>Pesan</span>
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </span>
                    </div>
                  </AppLink>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Transparent Workflow */}
        <section className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
            <div data-motion="reveal">
              <p className="font-mono text-xs text-zinc-500">Alur Pemesanan</p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Jelas dari spesifikasi sampai serah terima.
              </h2>
            </div>

            <div
              data-motion="stagger"
              className="intorma-card mt-8 grid grid-cols-1 gap-px overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800 sm:grid-cols-2 lg:grid-cols-4"
            >
              {WORKFLOW_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="bg-white dark:bg-[#09090b] p-6 flex flex-col justify-between gap-4"
                >
                  <span className="font-mono text-xs font-semibold text-[#0070f3]">
                    {step.num}
                  </span>
                  <div>
                    <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Payment & Verified Client Reviews */}
        <section id="pembayaran" className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              {/* Bank Transfer Column */}
              <div data-motion="reveal" className="lg:col-span-5 space-y-4">
                <div>
                  <p className="font-mono text-xs text-zinc-500">Pembayaran Langsung</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight">
                    Transfer bank, terverifikasi.
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {settings.note}
                  </p>
                  <div className="mt-2.5 text-xs text-zinc-500">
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
              <div className="lg:col-span-7 space-y-5">
                <div data-motion="reveal">
                  <p className="font-mono text-xs text-zinc-500">Ulasan Klien Terverifikasi</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight">
                    Pengalaman dari proyek nyata.
                  </h2>
                </div>

                <div
                  data-motion="stagger"
                  className="intorma-card overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
                >
                  {reviews.slice(0, 3).map((rev) => (
                    <article key={rev.id} className="p-5 space-y-2">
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
                          <span className="font-mono text-xs text-zinc-500">{rev.order_code}</span>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                        “{rev.comment}”
                      </p>
                      <p className="text-xs text-zinc-500">
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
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
          </div>
        </section>

        {/* 6. Aplikasi in.torma (PWA Download CTA + Pop-up) */}
        <section className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-12">
            <div
              data-motion="reveal"
              className="intorma-card flex flex-col gap-5 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <img
                  src="/icon.svg"
                  alt="Ikon Aplikasi in.torma"
                  className="intorma-pill size-12 shrink-0 border border-zinc-200 dark:border-zinc-800"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <BrandLogo className="h-4 w-auto" />
                    <span className="font-mono text-[11px] text-zinc-500">· Android · iOS · Desktop</span>
                  </div>
                  <h2 className="font-display text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                    Pasang aplikasi in.torma langsung di layar utama perangkatmu.
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                    Lacak pesanan, hitung kalkulator cetak, dan buka nota A4 lebih cepat tanpa perlu toko aplikasi.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <AppLink
                  href="/download"
                  className="intorma-pill comfort-target inline-flex items-center gap-2 bg-[#0070f3] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#005cc5] transition-colors"
                >
                  <Download aria-hidden="true" className="size-3.5" />
                  <span>Halaman Unduh App</span>
                </AppLink>
                <button
                  type="button"
                  onClick={() => setAppModalOpen(true)}
                  className="intorma-pill comfort-target inline-flex items-center gap-1.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Smartphone aria-hidden="true" className="size-3.5" />
                  <span>Panduan Pop-up</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Concise FAQ & Bottom CTA */}
        <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div data-motion="reveal" className="lg:col-span-5 space-y-3">
              <p className="font-mono text-xs text-zinc-500">Pertanyaan Umum</p>
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Hal yang sering ditanyakan.
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Masih ragu soal format file atau spesifikasi bahan? Konsultasikan langsung lewat
                WhatsApp studio.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <AppLink
                  href="/order"
                  className="intorma-pill comfort-target inline-flex items-center gap-2 bg-zinc-950 dark:bg-zinc-50 px-4 py-2 text-xs font-medium text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200"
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
                  className="intorma-pill comfort-target inline-flex items-center gap-2 border border-zinc-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  Chat WhatsApp
                </a>
              </div>
            </div>

            <div
              data-motion="reveal"
              className="intorma-card overflow-hidden lg:col-span-7 divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
            >
              {FAQS.slice(0, 5).map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <span className="font-mono text-zinc-400">{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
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
                className="intorma-pill inline-flex items-center gap-1.5 bg-[#0070f3] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#005cc5]"
              >
                <span>Buka Halaman Unduh</span>
                <ArrowRight className="size-3.5" />
              </AppLink>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="intorma-frame flex items-center gap-3.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3.5">
            <img src="/icon.svg" alt="Ikon in.torma" className="intorma-pill size-11 shrink-0" />
            <div>
              <BrandLogo className="h-4 w-auto" />
              <p className="mt-1 text-xs text-zinc-500">
                {isInstalled ? 'Sudah terpasang di perangkat ini' : 'Akses instan tanpa APK atau App Store'}
              </p>
            </div>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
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
