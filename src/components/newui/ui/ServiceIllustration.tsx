import React from 'react';
import type { Service } from '../../../lib/newui/types';

type ArtPalette = { main: string; accent: string };

const PALETTES: Record<string, ArtPalette> = {
  logo: { main: '#0070f3', accent: '#d4af37' },
  poster: { main: '#0070f3', accent: '#10b981' },
  feed: { main: '#38bdf8', accent: '#0070f3' },
  kemasan: { main: '#d4af37', accent: '#0070f3' },
  thumbnail: { main: '#0070f3', accent: '#f97316' },
  lain: { main: '#71717a', accent: '#0070f3' },
  'spanduk-flexi': { main: '#10b981', accent: '#d4af37' },
  'poster-a3': { main: '#10b981', accent: '#0070f3' },
  'kartu-nama': { main: '#0ea5e9', accent: '#d4af37' },
  'stiker-vinyl': { main: '#0070f3', accent: '#10b981' },
  'kaos-dtf': { main: '#38bdf8', accent: '#d4af37' },
  'x-banner': { main: '#10b981', accent: '#0070f3' },
  'poster-a2': { main: '#0070f3', accent: '#d4af37' },
  'kartu-pos': { main: '#10b981', accent: '#f97316' },
  'stiker-label': { main: '#10b981', accent: '#d4af37' },
  'foto-produk': { main: '#d4af37', accent: '#0070f3' },
  'desain-web': { main: '#0070f3', accent: '#10b981' },
  copywriting: { main: '#0ea5e9', accent: '#d4af37' },
  default: { main: '#0070f3', accent: '#d4af37' },
};

function artwork(id: string, mainFill: string, accentFill: string): React.ReactNode {
  switch (id) {
    case 'logo':
      return (
        <>
          <rect
            x={24}
            y={16}
            width={72}
            height={58}
            rx={6}
            fill="currentColor"
            fillOpacity={0.04}
            stroke="currentColor"
            strokeOpacity={0.22}
          />
          <path
            d="M44 28 H62 A8 8 0 0 1 70 36 V48 A8 8 0 0 1 62 56 H38 V34 A6 6 0 0 1 44 28 Z"
            fill={mainFill}
            fillOpacity={0.85}
          />
          <circle cx={54} cy={42} r={5} fill={accentFill} />
          <rect x={76} y={24} width={12} height={12} rx={2} fill={mainFill} />
          <rect x={76} y={40} width={12} height={12} rx={2} fill={accentFill} />
          <rect x={76} y={56} width={12} height={12} rx={2} fill="currentColor" fillOpacity={0.28} />
          <path d="M34 64 H64" stroke="currentColor" strokeOpacity={0.35} />
        </>
      );
    case 'poster':
      return (
        <>
          <rect
            x={18}
            y={14}
            width={34}
            height={62}
            rx={3}
            fill={mainFill}
            fillOpacity={0.22}
            stroke="currentColor"
            strokeOpacity={0.28}
          />
          <rect x={22} y={20} width={26} height={18} rx={2} fill={accentFill} fillOpacity={0.82} />
          <path d="M22 45 H48 M22 52 H42 M22 59 H45" stroke="currentColor" strokeOpacity={0.32} />
          <rect
            x={58}
            y={26}
            width={46}
            height={30}
            rx={3}
            fill={accentFill}
            fillOpacity={0.22}
            stroke="currentColor"
            strokeOpacity={0.28}
          />
          <rect x={63} y={31} width={16} height={12} rx={2} fill={mainFill} fillOpacity={0.85} />
          <path d="M83 34 H99 M83 41 H95" stroke="currentColor" strokeOpacity={0.35} />
        </>
      );
    case 'feed':
      return (
        <>
          {[
            [24, 18],
            [50, 18],
            [76, 18],
            [24, 45],
            [50, 45],
            [76, 45],
          ].map(([x, y], i) => (
            <g key={i}>
              <rect
                x={x}
                y={y}
                width={21}
                height={21}
                rx={2.5}
                fill={i % 2 === 0 ? mainFill : accentFill}
                fillOpacity={0.35}
                stroke="currentColor"
                strokeOpacity={0.22}
              />
              {i % 3 === 0 && (
                <circle cx={x + 10.5} cy={y + 10.5} r={4} fill={accentFill} fillOpacity={0.9} />
              )}
              {i % 3 === 1 && (
                <rect
                  x={x + 5.5}
                  y={y + 5.5}
                  width={10}
                  height={10}
                  rx={1.5}
                  fill="currentColor"
                  fillOpacity={0.35}
                />
              )}
              {i % 3 === 2 && (
                <path
                  d={`M${x + 5.5} ${y + 15.5} L${x + 10.5} ${y + 6} L${x + 15.5} ${y + 15.5} Z`}
                  fill="currentColor"
                  fillOpacity={0.35}
                />
              )}
            </g>
          ))}
        </>
      );
    case 'kemasan':
      return (
        <>
          <path
            d="M60 18 L92 34 V68 L60 84 L28 68 V34 Z"
            fill={mainFill}
            fillOpacity={0.35}
            stroke="currentColor"
            strokeOpacity={0.32}
          />
          <path d="M28 34 L60 50 L92 34 M60 50 V84" stroke="currentColor" strokeOpacity={0.35} />
          <polygon points="34,48 54,58 54,76 34,66" fill={accentFill} fillOpacity={0.88} />
          <path d="M38 58 H50" stroke="currentColor" strokeOpacity={0.45} />
        </>
      );
    case 'thumbnail':
      return (
        <>
          <rect
            x={16}
            y={22}
            width={88}
            height={46}
            rx={5}
            fill={mainFill}
            fillOpacity={0.22}
            stroke="currentColor"
            strokeOpacity={0.28}
          />
          <rect x={22} y={28} width={40} height={34} rx={2.5} fill={accentFill} fillOpacity={0.78} />
          <path d="M37 38 L50 45 L37 52 Z" fill="#ffffff" stroke="none" />
          <path d="M68 33 H96 M68 41 H90 M68 49 H94" stroke="currentColor" strokeOpacity={0.34} />
          <circle cx={92} cy={59} r={3.5} fill={accentFill} />
        </>
      );
    case 'lain':
      return (
        <>
          <path
            d="M28 24 H78 A6 6 0 0 1 84 30 V54 A6 6 0 0 1 78 60 H46 L34 72 V60 H28 A6 6 0 0 1 22 54 V30 A6 6 0 0 1 28 24 Z"
            fill={mainFill}
            fillOpacity={0.26}
            stroke="currentColor"
            strokeOpacity={0.28}
          />
          <path d="M36 42 H70 M36 49 H58" stroke={accentFill} strokeWidth={2.2} />
          <circle cx={78} cy={30} r={4} fill={accentFill} stroke="none" />
        </>
      );
    case 'spanduk-flexi':
      return (
        <>
          <path
            d="M14 32 C30 27 50 37 70 32 C90 27 106 37 106 32 V58 C106 63 90 53 70 58 C50 63 30 53 14 58 Z"
            fill={mainFill}
            fillOpacity={0.36}
            stroke="currentColor"
            strokeOpacity={0.28}
          />
          <path d="M10 22 V70 M110 22 V70" stroke="currentColor" strokeOpacity={0.45} strokeWidth={2} />
          <circle cx={20} cy={35} r={2.2} fill={accentFill} stroke="none" />
          <circle cx={100} cy={35} r={2.2} fill={accentFill} stroke="none" />
          <circle cx={20} cy={55} r={2.2} fill={accentFill} stroke="none" />
          <circle cx={100} cy={55} r={2.2} fill={accentFill} stroke="none" />
          <path d="M30 43 H90 M36 50 H80" stroke="currentColor" strokeOpacity={0.38} />
        </>
      );
    case 'poster-a3':
      return (
        <>
          <path
            d="M34 12 H78 L92 26 V78 H34 Z"
            fill={mainFill}
            fillOpacity={0.24}
            stroke="currentColor"
            strokeOpacity={0.28}
          />
          <path d="M78 12 V26 H92" stroke="currentColor" strokeOpacity={0.32} />
          <rect x={41} y={30} width={44} height={29} rx={2} fill={accentFill} fillOpacity={0.78} />
          <path d="M41 66 H78 M41 72 H68" stroke="currentColor" strokeOpacity={0.34} />
          <path d="M29 12 H32 M29 78 H32 M94 78 H97" stroke={accentFill} strokeWidth={1.5} />
        </>
      );
    case 'kartu-nama':
      return (
        <>
          <rect
            x={22}
            y={34}
            width={56}
            height={34}
            rx={3}
            fill={accentFill}
            fillOpacity={0.28}
            stroke="currentColor"
            strokeOpacity={0.25}
          />
          <rect
            x={40}
            y={23}
            width={58}
            height={36}
            rx={3}
            fill={mainFill}
            fillOpacity={0.42}
            stroke="currentColor"
            strokeOpacity={0.32}
          />
          <circle cx={52} cy={34} r={5.5} fill={accentFill} />
          <path d="M64 30 H90 M64 37 H84 M48 49 H90 M48 54 H78" stroke="currentColor" strokeOpacity={0.35} />
        </>
      );
    case 'stiker-vinyl':
      return (
        <>
          <path
            d="M34 16 H84 V56 C84 65 77 72 68 72 H34 C27 72 22 67 22 60 V28 C22 21 27 16 34 16 Z"
            fill={mainFill}
            fillOpacity={0.38}
            stroke="currentColor"
            strokeOpacity={0.26}
          />
          <path
            d="M35 22 H84 V55 C76 54 72 58 71 67 H35 C31 67 28 64 28 60 V28 C28 24 31 22 35 22 Z"
            fill="none"
            stroke="currentColor"
            strokeDasharray="3 3"
            opacity={0.65}
          />
          <path d="m55 30 5 7 8-2-2 8 7 5-8 3-2 8-6-6-8 2 3-8-6-6 8-2Z" fill={accentFill} stroke="none" />
          <path d="M71 57 V69 C71 62 76 58 84 56 Z" fill="currentColor" fillOpacity={0.25} />
        </>
      );
    case 'x-banner':
      return (
        <>
          {/* Standing X-Banner tripod & crossed poles behind vertical banner */}
          <path d="M40 76 L80 22 M80 76 L40 22" stroke="currentColor" opacity={0.48} strokeWidth={1.8} />
          <path d="M60 56 V78" stroke="currentColor" opacity={0.4} strokeWidth={1.6} />
          {/* Vertical 60x160 standing banner panel */}
          <rect
            x={42}
            y={12}
            width={36}
            height={58}
            rx={2}
            fill={mainFill}
            fillOpacity={0.42}
            stroke="currentColor"
            strokeOpacity={0.32}
          />
          <rect x={47} y={19} width={26} height={16} rx={1.5} fill={accentFill} fillOpacity={0.85} />
          <path d="M48 42 H72 M48 49 H66 M48 56 H62" stroke="currentColor" opacity={0.45} />
          <circle cx={44} cy={15} r={1.8} fill={accentFill} stroke="none" />
          <circle cx={76} cy={15} r={1.8} fill={accentFill} stroke="none" />
          <circle cx={44} cy={67} r={1.8} fill={accentFill} stroke="none" />
          <circle cx={76} cy={67} r={1.8} fill={accentFill} stroke="none" />
        </>
      );
    case 'poster-a2':
      return (
        <>
          <rect x={28} y={11} width={64} height={68} rx={2} fill={mainFill} fillOpacity={0.26} stroke="currentColor" strokeOpacity={0.3} />
          <path d="M28 19 H92" stroke="currentColor" opacity={0.3} />
          <path d="m38 59 14-21 9 11 8-8 13 18" fill={accentFill} fillOpacity={0.82} />
          <circle cx={72} cy={31} r={4.5} fill={accentFill} stroke="none" />
          <rect x={22} y={71} width={76} height={6} rx={2} fill={mainFill} fillOpacity={0.75} />
        </>
      );
    case 'kartu-pos':
      return (
        <>
          <rect x={20} y={22} width={80} height={50} rx={3} fill={mainFill} fillOpacity={0.32} stroke="currentColor" strokeOpacity={0.28} />
          <rect x={26} y={28} width={38} height={36} rx={2} fill={accentFill} fillOpacity={0.8} />
          <circle cx={55} cy={36} r={3.5} fill="#ffffff" stroke="none" />
          <path d="m29 58 10-10 8 7 6-5 8 8" fill="#ffffff" fillOpacity={0.85} stroke="none" />
          <rect x={74} y={28} width={16} height={14} rx={1.5} fill={accentFill} fillOpacity={0.45} strokeDasharray="2 2" />
          <path d="M72 50 H92 M72 56 H92 M72 62 H86" stroke="currentColor" opacity={0.55} />
        </>
      );
    case 'stiker-label':
      return (
        <>
          {/* Roll of product stickers + packaged bottle */}
          <path d="M52 13 H68 V22 H52 Z" fill={accentFill} />
          <path
            d="M46 22 H74 L80 32 V73 A4 4 0 0 1 76 77 H44 A4 4 0 0 1 40 73 V32 Z"
            fill={mainFill}
            fillOpacity={0.28}
            stroke="currentColor"
            strokeOpacity={0.3}
          />
          <rect x={44} y={40} width={32} height={22} rx={2} fill={accentFill} fillOpacity={0.88} />
          <path d="M49 48 H71 M49 54 H64" stroke="#ffffff" strokeWidth={1.6} />
          <circle cx={60} cy={69} r={2} fill={mainFill} stroke="none" />
        </>
      );
    case 'foto-produk':
      return (
        <>
          <rect x={22} y={30} width={70} height={44} rx={5} fill={mainFill} fillOpacity={0.34} stroke="currentColor" strokeOpacity={0.3} />
          <path d="m37 30 5-9 H68 l5 9" fill={mainFill} fillOpacity={0.34} stroke="currentColor" strokeOpacity={0.3} />
          <circle cx={57} cy={52} r={14} fill="currentColor" fillOpacity={0.1} />
          <circle cx={57} cy={52} r={9.5} fill={accentFill} fillOpacity={0.88} />
          <circle cx={57} cy={52} r={4} fill="currentColor" fillOpacity={0.75} stroke="none" />
          <rect x={93} y={22} width={10} height={6} rx={1.5} fill={accentFill} />
          <path d="M93 52 H103 M98 47 V57" stroke="currentColor" opacity={0.6} />
        </>
      );
    case 'desain-web':
      return (
        <>
          <rect x={14} y={14} width={68} height={45} rx={3} fill={mainFill} fillOpacity={0.28} stroke="currentColor" strokeOpacity={0.3} />
          <path d="M14 23 H82" stroke="currentColor" opacity={0.45} />
          <circle cx={21} cy={18.5} r={1.3} fill={accentFill} stroke="none" />
          <circle cx={26} cy={18.5} r={1.3} fill="currentColor" fillOpacity={0.45} stroke="none" />
          <rect x={20} y={29} width={22} height={18} rx={1.5} fill={accentFill} fillOpacity={0.82} />
          <path d="M47 32 H74 M47 38 H69 M47 44 H72" stroke="currentColor" opacity={0.55} />
          <path d="M38 59 V66 M56 59 V66 M30 66 H64" />
          <rect x={78} y={23} width={25} height={49} rx={4} fill={mainFill} fillOpacity={0.85} stroke="currentColor" strokeOpacity={0.35} />
          <rect x={82} y={28} width={17} height={34} rx={1.5} fill="#ffffff" fillOpacity={0.22} />
          <path d="M85 35 H96 M85 41 H96 M85 47 H92" stroke="#ffffff" opacity={0.8} />
          <circle cx={90.5} cy={67} r={1.5} fill="#ffffff" stroke="none" />
        </>
      );
    case 'copywriting':
      return (
        <>
          <path d="M26 14 H76 L90 28 V78 H26 Z" fill={mainFill} fillOpacity={0.24} stroke="currentColor" strokeOpacity={0.28} />
          <path d="M76 14 V28 H90" stroke="currentColor" strokeOpacity={0.32} />
          <path d="M36 37 H76 M36 46 H76 M36 55 H62" stroke={accentFill} strokeWidth={1.9} />
          <path d="M36 64 H54" opacity={0.3} />
          <path d="m70 70 22-22 6 6-22 22-8 2Z" fill={accentFill} fillOpacity={0.95} />
        </>
      );
    case 'kaos-dtf':
      return (
        <>
          <path
            d="M44 16 30 23 20 38 l10 7 6-7 v34 H84 V38 l6 7 10-7 -10-15 -14-7 -8 6 H52 Z"
            fill={mainFill}
            fillOpacity={0.34}
            stroke="currentColor"
            strokeOpacity={0.3}
          />
          <path d="M52 22 c3 5 7 7 8 7 s5-2 8-7" opacity={0.5} />
          <rect
            x={46}
            y={41}
            width={28}
            height={24}
            rx={2}
            fill={accentFill}
            fillOpacity={0.78}
            strokeDasharray="3 3"
          />
          <path d="m54 53 6-6 6 6-6 6Z" fill="#ffffff" stroke="none" />
        </>
      );
    default:
      return (
        <>
          <rect x={30} y={16} width={54} height={60} rx={3} fill={mainFill} fillOpacity={0.28} />
          <path d="M42 32 H72 M42 42 H72 M42 52 H62" stroke={accentFill} opacity={0.95} />
          <path d="m78 60 12-12 5 5-12 12-7 2Z" fill={accentFill} opacity={0.95} />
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
      className={framed ? 'h-full w-full p-2.5 text-zinc-700 dark:text-zinc-200' : className}
    >
      <g vectorEffect="non-scaling-stroke">{artwork(service.id, palette.main, palette.accent)}</g>
    </svg>
  );

  if (!framed) return svgEl;

  return (
    <div
      className={`intorma-frame relative flex items-center justify-center overflow-hidden border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-950/90 ${className}`}
      aria-hidden="true"
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full text-zinc-300/60 dark:text-zinc-800/80"
        viewBox="0 0 240 120"
        fill="none"
      >
        <path
          d="M0 30 H240 M0 60 H240 M0 90 H240 M60 0 V120 M120 0 V120 M180 0 V120"
          stroke="currentColor"
          strokeWidth="0.75"
        />
      </svg>
      {svgEl}
    </div>
  );
}

