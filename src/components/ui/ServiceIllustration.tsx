import React from 'react';
import type { Service } from '../../lib/types';

type ArtPalette = { main: string; accent: string };

const FALLBACK_PALETTE: ArtPalette = { main: 'var(--art-main)', accent: 'var(--art-accent)' };

/**
 * Setiap layanan memakai pasangan tinta dari palet cetak (indigo, cyan,
 * magenta, amber, emerald) supaya ilustrasi tidak lagi hitam-putih dan tetap
 * konsisten dengan aksen merek.
 */
const PALETTES: Record<string, ArtPalette> = {
  // Desain
  logo: { main: 'var(--brand-1)', accent: 'var(--brand-2)' },
  poster: { main: 'var(--brand-3)', accent: 'var(--brand-4)' },
  feed: { main: 'var(--brand-2)', accent: 'var(--brand-1)' },
  kemasan: { main: 'var(--brand-4)', accent: 'var(--brand-5)' },
  thumbnail: { main: 'var(--brand-1)', accent: 'var(--brand-3)' },
  'foto-produk': { main: 'var(--brand-5)', accent: 'var(--brand-4)' },
  'design-lain': { main: 'var(--brand-5)', accent: 'var(--brand-2)' },
  lain: { main: 'var(--brand-5)', accent: 'var(--brand-2)' },
  // Cetak
  'spanduk-flexi': { main: 'var(--brand-3)', accent: 'var(--brand-4)' },
  'poster-a3': { main: 'var(--brand-1)', accent: 'var(--brand-3)' },
  'poster-a2': { main: 'var(--brand-1)', accent: 'var(--brand-2)' },
  'kartu-nama': { main: 'var(--brand-4)', accent: 'var(--brand-1)' },
  'id-card': { main: 'var(--brand-2)', accent: 'var(--brand-1)' },
  'stiker-vinyl': { main: 'var(--brand-3)', accent: 'var(--brand-2)' },
  'stiker-label': { main: 'var(--brand-2)', accent: 'var(--brand-3)' },
  'kaos-dtf': { main: 'var(--brand-5)', accent: 'var(--brand-3)' },
  'x-banner': { main: 'var(--brand-3)', accent: 'var(--brand-1)' },
  'kartu-pos': { main: 'var(--brand-4)', accent: 'var(--brand-5)' },
  default: FALLBACK_PALETTE,
};

function artwork(id: string, mainFill: string, accentFill: string): React.ReactNode {
  switch (id) {
    case 'logo':
      return (
        <>
          {/* Brand Identity / Logo Creation Guide */}
          <rect x={18} y={16} width={84} height={58} rx={4} fill="currentColor" fillOpacity={0.03} stroke="currentColor" strokeOpacity={0.2} />
          {/* Golden ratio circle mark */}
          <circle cx={46} cy={45} r={16} fill="none" stroke={mainFill} strokeWidth={2} strokeDasharray="3 2" opacity={0.65} />
          <polygon points="46,25 61,52 31,52" fill={mainFill} fillOpacity={0.88} />
          <circle cx={46} cy={43} r={5} fill={accentFill} />
          {/* Color swatch palette chips */}
          <rect x={72} y={24} width={10} height={10} rx={2} fill={mainFill} />
          <rect x={72} y={38} width={10} height={10} rx={2} fill={accentFill} />
          <rect x={72} y={52} width={10} height={10} rx={2} fill="currentColor" fillOpacity={0.3} />
          <path d="M26 24 H56" stroke="currentColor" strokeOpacity={0.35} strokeWidth={1.5} />
        </>
      );
    case 'poster':
      return (
        <>
          {/* Professional Event / Promo Poster */}
          <rect x={22} y={12} width={42} height={66} rx={3} fill={mainFill} fillOpacity={0.42} stroke="currentColor" strokeOpacity={0.25} />
          <rect x={27} y={18} width={32} height={22} rx={2} fill={accentFill} fillOpacity={0.85} />
          <path d="M27 46 H59 M27 53 H52 M27 60 H55" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.5} />
          {/* Secondary smaller poster layout */}
          <rect x={68} y={22} width={30} height={46} rx={3} fill={accentFill} fillOpacity={0.42} stroke="currentColor" strokeOpacity={0.25} />
          <rect x={73} y={28} width={20} height={14} rx={1.5} fill={mainFill} fillOpacity={0.85} />
          <path d="M73 48 H93 M73 54 H87" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.5} />
        </>
      );
    case 'feed':
      return (
        <>
          {/* Instagram 3x3 Grid Feed Aesthetic */}
          <rect x={18} y={8} width={84} height={76} rx={4} fill="currentColor" fillOpacity={0.03} stroke="currentColor" strokeOpacity={0.25} />
          {[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => [26 + col * 24, 14 + row * 24])).map(([x, y], i) => (
            <g key={i}>
              <rect x={x} y={y} width={20} height={20} rx={2} fill={i % 2 === 0 ? mainFill : accentFill} fillOpacity={0.52} stroke="currentColor" strokeOpacity={0.2} />
              {i === 1 && <circle cx={x + 10} cy={y + 10} r={5} fill={accentFill} fillOpacity={0.9} />}
              {i === 4 && <rect x={x + 5} y={y + 5} width={10} height={10} rx={2} fill={mainFill} fillOpacity={0.8} />}
            </g>
          ))}
        </>
      );
    case 'kemasan':
      return (
        <>
          {/* 3D Product Packaging Box & Die-Cut Label */}
          <path d="M60 16 L94 33 V69 L60 86 L26 69 V33 Z" fill={mainFill} fillOpacity={0.52} stroke="currentColor" strokeOpacity={0.3} />
          <path d="M26 33 L60 50 L94 33 M60 50 V86" stroke="currentColor" strokeOpacity={0.35} />
          <polygon points="34,46 54,56 54,74 34,64" fill={accentFill} fillOpacity={0.9} />
          <path d="M38 56 H50" stroke="#ffffff" strokeWidth={1.5} />
        </>
      );
    case 'thumbnail':
      return (
        <>
          {/* YouTube / Podcast Cover Thumbnail */}
          <rect x={16} y={20} width={88} height={50} rx={4} fill={mainFill} fillOpacity={0.46} stroke="currentColor" strokeOpacity={0.3} />
          <rect x={22} y={26} width={42} height={38} rx={2.5} fill={accentFill} fillOpacity={0.85} />
          <polygon points="38,40 52,45 38,50" fill="#ffffff" />
          <path d="M70 34 H96 M70 42 H88 M70 50 H93" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.5} />
          <circle cx={92} cy={61} r={3.5} fill={accentFill} />
        </>
      );
    case 'lain':
      return (
        <>
          {/* Custom Studio Creative Service Request */}
          <path d="M28 22 H78 A6 6 0 0 1 84 28 V56 A6 6 0 0 1 78 62 H48 L34 74 V62 H28 A6 6 0 0 1 22 56 V28 A6 6 0 0 1 28 22 Z" fill={mainFill} fillOpacity={0.5} stroke="currentColor" strokeOpacity={0.3} />
          <path d="M36 40 H70 M36 48 H58" stroke={accentFill} strokeWidth={2.2} strokeLinecap="round" />
          <circle cx={78} cy={28} r={4} fill={accentFill} />
        </>
      );
    case 'spanduk-flexi':
      return (
        <>
          {/* Wide Outdoor Banner with Grommets & Tension Ropes */}
          <path d="M12 30 C30 24 50 38 70 30 C90 22 108 36 108 30 V60 C108 66 90 52 70 60 C50 68 30 54 12 60 Z" fill={mainFill} fillOpacity={0.58} stroke="currentColor" strokeOpacity={0.3} />
          <path d="M8 20 V70 M112 20 V70" stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
          <circle cx={16} cy={33} r={2.5} fill={accentFill} />
          <circle cx={104} cy={33} r={2.5} fill={accentFill} />
          <circle cx={16} cy={57} r={2.5} fill={accentFill} />
          <circle cx={104} cy={57} r={2.5} fill={accentFill} />
          <path d="M28 42 H92 M36 50 H84" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.5} />
        </>
      );
    case 'poster-a3':
      return (
        <>
          {/* Kertas portrait A3: foto di atas, teks di bawah */}
          <path d="M34 10 H76 L88 22 V80 H34 Z" fill={mainFill} fillOpacity={0.5} stroke="currentColor" strokeOpacity={0.3} />
          <path d="M76 10 V22 H88" stroke="currentColor" strokeOpacity={0.35} />
          <rect x={41} y={18} width={40} height={30} rx={2} fill={accentFill} fillOpacity={0.85} />
          <path d="M41 48 L53 36 L62 44 L68 38 L81 48 Z" fill={mainFill} fillOpacity={0.6} />
          <path d="M41 56 H81 M41 63 H74 M41 70 H78" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.5} />
        </>
      );
    case 'id-card':
      return (
        <>
          {/* ID card CR80: sudut membulat, slot tali atas, foto dan strip data */}
          <rect x={30} y={14} width={42} height={60} rx={5} fill={mainFill} fillOpacity={0.3} stroke="currentColor" strokeOpacity={0.3} />
          <rect x={53} y={14} width={42} height={60} rx={5} fill={mainFill} fillOpacity={0.36} stroke="currentColor" strokeOpacity={0.22} />
          <rect x={59} y={25} width={30} height={34} rx={2.5} fill={accentFill} fillOpacity={0.8} />
          <circle cx={74} cy={37} r={5} fill="#ffffff" fillOpacity={0.9} />
          <path d="M65 53 C67 46 81 46 83 53" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" />
          <path d="M59 64 H84 M59 69 H76" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.6} />
          <circle cx={74} cy={19} r={2.6} fill="none" stroke="currentColor" strokeOpacity={0.55} />
          <path d="M36 28 H50 M36 34 H48 M36 40 H46" stroke="currentColor" strokeOpacity={0.35} strokeWidth={1.4} />
          <rect x={36} y={52} width={14} height={9} rx={1.5} fill={accentFill} fillOpacity={0.45} />
        </>
      );
    case 'kartu-nama':
      return (
        <>
          <rect x={20} y={32} width={58} height={36} rx={3} fill={accentFill} fillOpacity={0.5} stroke="currentColor" strokeOpacity={0.28} />
          <rect x={42} y={22} width={58} height={36} rx={3} fill={mainFill} fillOpacity={0.45} stroke="currentColor" strokeOpacity={0.32} />
          <circle cx={54} cy={33} r={5} fill={accentFill} />
          <path d="M64 29 H92 M64 36 H86 M50 48 H92 M50 54 H78" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.5} />
        </>
      );
    case 'stiker-vinyl':
      return (
        <>
          {/* Stiker bulat die-cut dengan garis potong dan sudut terkelupas */}
          <circle cx={58} cy={44} r={28} fill={mainFill} fillOpacity={0.3} stroke="currentColor" strokeOpacity={0.3} />
          <circle cx={58} cy={44} r={33} fill="none" stroke="currentColor" strokeDasharray="3 3" opacity={0.5} />
          <path d="M58 58 C48 51 44 47 44 41 A6.5 6.5 0 0 1 58 38 A6.5 6.5 0 0 1 72 41 C72 47 68 51 58 58 Z" fill={accentFill} />
          <path d="M84 74 Q90 72 92 64" stroke="currentColor" strokeOpacity={0.4} />
        </>
      );
    case 'x-banner':
      return (
        <>
          {/* Roll-up banner berdiri: kepala gulungan, bidang cetak, dan kaki penyangga */}
          <rect x={34} y={10} width={52} height={7} rx={2} fill="currentColor" fillOpacity={0.45} stroke="currentColor" strokeOpacity={0.35} />
          <rect x={40} y={17} width={40} height={52} rx={1.5} fill={mainFill} fillOpacity={0.4} stroke="currentColor" strokeOpacity={0.3} />
          <rect x={46} y={24} width={28} height={20} rx={1.5} fill={accentFill} fillOpacity={0.85} />
          <path d="M47 52 H73 M47 58 H67" stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.5} />
          <path d="M40 69 H80 M46 69 L38 80 M74 69 L82 80" stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
        </>
      );
    case 'poster-a2':
      return (
        <>
          {/* Poster besar: judul, gambar utama, dan baris informasi */}
          <rect x={24} y={8} width={72} height={74} rx={2} fill={mainFill} fillOpacity={0.46} stroke="currentColor" strokeOpacity={0.3} />
          <rect x={30} y={14} width={60} height={8} rx={1.5} fill={accentFill} fillOpacity={0.9} />
          <circle cx={60} cy={44} r={15} fill={accentFill} fillOpacity={0.85} />
          <path d="M44 66 H76" stroke="currentColor" strokeOpacity={0.3} strokeWidth={1.5} />
          <path d="M36 74 H84" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1.5} />
        </>
      );
    case 'kartu-pos':
      return (
        <>
          <rect x={18} y={20} width={84} height={52} rx={3} fill={mainFill} fillOpacity={0.3} stroke="currentColor" strokeOpacity={0.3} />
          {/* Kartu pos: gambar di kiri, prangko dan alamat di kanan */}
          <rect x={24} y={26} width={38} height={40} rx={2} fill={accentFill} fillOpacity={0.82} />
          <rect x={84} y={26} width={11} height={13} rx={1} fill={accentFill} stroke="currentColor" strokeOpacity={0.35} />
          <path d="M70 48 H94 M70 55 H94 M70 62 H86" stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.5} />
        </>
      );
    case 'stiker-label':
      return (
        <>
          {/* Die-cut product sticker with a peeled corner */}
          <path d="M22 26 H98 V70 L86 82 H22 Z" fill={mainFill} fillOpacity={0.52} stroke="currentColor" strokeOpacity={0.3} />
          <path d="M86 82 V70 H98" fill="none" stroke="currentColor" strokeOpacity={0.35} />
          <rect x={30} y={34} width={22} height={34} rx={2} fill={accentFill} fillOpacity={0.9} />
          <path d="M58 40 H90 M58 48 H84 M58 56 H88" stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.5} />
        </>
      );
    case 'foto-produk':
      return (
        <>
          <rect x={20} y={28} width={74} height={46} rx={4} fill={mainFill} fillOpacity={0.55} stroke="currentColor" strokeOpacity={0.3} />
          <path d="m36 28 5-8 H69 l5 8" fill={mainFill} fillOpacity={0.55} stroke="currentColor" strokeOpacity={0.3} />
          <circle cx={57} cy={51} r={12} fill={accentFill} fillOpacity={0.85} />
          <circle cx={57} cy={51} r={4} fill="#ffffff" />
        </>
      );
    case 'kaos-dtf':
      return (
        <>
          <path d="M44 16 30 22 20 36 l10 6 6-6 v36 H84 V36 l6 6 10-6 -10-14 -14-6 -8 6 H52 Z" fill={mainFill} fillOpacity={0.58} stroke="currentColor" strokeOpacity={0.3} />
          <rect x={46} y={40} width={28} height={24} rx={2} fill={accentFill} fillOpacity={0.82} strokeDasharray="3 3" />
          {/* Motif sablon berupa matahari, bukan ikon video */}
          <circle cx={60} cy={52} r={5} fill="#ffffff" />
          <path d="M60 41 V44 M60 60 V63 M49 52 H52 M68 52 H71 M52.5 44.5 L54.6 46.6 M65.4 57.4 L67.5 59.5 M67.5 44.5 L65.4 46.6 M54.6 57.4 L52.5 59.5" stroke="#ffffff" strokeWidth={1.5} />
        </>
      );
    default:
      return (
        <>
          <rect x={30} y={16} width={54} height={60} rx={3} fill={mainFill} fillOpacity={0.52} />
          <path d="M42 32 H72 M42 42 H72 M42 52 H62" stroke={accentFill} strokeWidth={2} />
        </>
      );
  }
}

export function ServiceIllustration({
  service,
  className = 'w-full h-36',
  framed = true,
}: {
  service: Pick<Service, 'id'> & { category?: Service['category'] };
  className?: string;
  framed?: boolean;
}) {
  const palette = PALETTES[service.id] ?? PALETTES.default;

  const svgEl = (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 90"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={
        (framed ? 'h-full w-full p-2.5 text-[var(--v2-text-base)]' : className) + ' ink-art'
      }
    >
      <g vectorEffect="non-scaling-stroke">{artwork(service.id, palette.main, palette.accent)}</g>
    </svg>
  );

  if (!framed) return svgEl;

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] ${className}`}
      aria-hidden="true"
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full text-[var(--v2-border-base)] opacity-60"
        viewBox="0 0 240 120"
        fill="none"
      >
        <path
          d="M0 30 H240 M0 60 H240 M0 90 H240 M60 0 V120 M120 0 V120 M180 0 V120"
          stroke="currentColor"
          strokeWidth="0.5"
        />
      </svg>
      {svgEl}
    </div>
  );
}
