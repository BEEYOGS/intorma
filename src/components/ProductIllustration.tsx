import type { ReactNode } from "react";

type ArtPalette = { main: string; accent: string };

const PALETTES: Record<string, ArtPalette> = {
  logo: { main: "#5EEAD4", accent: "#FDBA74" },
  poster: { main: "#F9A8D4", accent: "#FDE68A" },
  feed: { main: "#C4B5FD", accent: "#93C5FD" },
  kemasan: { main: "#5EEAD4", accent: "#FDBA74" },
  thumbnail: { main: "#FDBA74", accent: "#C4B5FD" },
  lain: { main: "#93C5FD", accent: "#F9A8D4" },
  "spanduk-flexi": { main: "#FDBA74", accent: "#FDE68A" },
  "poster-a3": { main: "#F9A8D4", accent: "#5EEAD4" },
  "kartu-nama": { main: "#93C5FD", accent: "#FDE68A" },
  "stiker-vinyl": { main: "#22D3EE", accent: "#F472B6" },
  "kaos-dtf": { main: "#A78BFA", accent: "#38BDF8" },
  "x-banner": { main: "#F97316", accent: "#EC4899" },
  "poster-a2": { main: "#818CF8", accent: "#FB923C" },
  "kartu-pos": { main: "#34D399", accent: "#FDBA74" },
  "stiker-label": { main: "#4ADE80", accent: "#FB7185" },
  "foto-produk": { main: "#FBBF24", accent: "#38BDF8" },
  "desain-web": { main: "#38BDF8", accent: "#F472B6" },
  copywriting: { main: "#FB923C", accent: "#FDE047" },
  default: { main: "#38BDF8", accent: "#F472B6" },
};

function artwork(id: string, mainFill: string, accentFill: string): ReactNode {
  switch (id) {
    case "logo":
      return (
        <>
          <rect x={26} y={18} width={68} height={54} rx={8} fill="currentColor" fillOpacity={0.05} stroke="currentColor" strokeOpacity={0.2} />
          <path d="M44 30 L60 30 L66 42 L60 54 L44 54 L38 42 Z" fill={mainFill} fillOpacity={0.88} />
          <circle cx={52} cy={42} r={4} fill={accentFill} />
          <rect x={72} y={24} width={14} height={14} rx={3} fill={mainFill} />
          <rect x={72} y={42} width={14} height={14} rx={3} fill={accentFill} />
          <rect x={72} y={60} width={14} height={14} rx={3} fill="currentColor" fillOpacity={0.35} />
          <path d="M34 62 H60" stroke="currentColor" strokeOpacity={0.35} />
          <path d="M34 68 H52" stroke="currentColor" strokeOpacity={0.22} />
        </>
      );

    case "poster":
      return (
        <>
          <rect x={16} y={14} width={34} height={62} rx={4} fill={mainFill} fillOpacity={0.32} stroke="currentColor" strokeOpacity={0.22} />
          <rect x={20} y={20} width={26} height={18} rx={2} fill={accentFill} fillOpacity={0.82} />
          <path d="M20 44 H46" stroke="currentColor" strokeOpacity={0.3} />
          <path d="M20 50 H40" stroke="currentColor" strokeOpacity={0.2} />
          <path d="M20 56 H44" stroke="currentColor" strokeOpacity={0.2} />
          <rect x={56} y={26} width={48} height={28} rx={4} fill={accentFill} fillOpacity={0.28} stroke="currentColor" strokeOpacity={0.22} />
          <rect x={60} y={30} width={18} height={12} rx={2} fill={mainFill} fillOpacity={0.82} />
          <path d="M82 34 H98" stroke="currentColor" strokeOpacity={0.32} />
          <path d="M82 40 H94" stroke="currentColor" strokeOpacity={0.2} />
        </>
      );

    case "feed":
      return (
        <>
          {[
            [24, 18],
            [52, 18],
            [80, 18],
            [24, 46],
            [52, 46],
            [80, 46],
          ].map(([x, y], i) => (
            <g key={i}>
              <rect x={x} y={y} width={22} height={22} rx={3} fill={i % 2 === 0 ? mainFill : accentFill} fillOpacity={0.42} stroke="currentColor" strokeOpacity={0.2} />
              {i % 3 === 0 && <circle cx={x + 11} cy={y + 11} r={4} fill={accentFill} fillOpacity={0.9} />}
              {i % 3 === 1 && <rect x={x + 5} y={y + 5} width={12} height={12} rx={2} fill="currentColor" fillOpacity={0.35} />}
              {i % 3 === 2 && <path d={`M${x + 6} ${y + 16} L${x + 11} ${y + 6} L${x + 16} ${y + 16} Z`} fill="currentColor" fillOpacity={0.35} />}
            </g>
          ))}
        </>
      );

    case "kemasan":
      return (
        <>
          <path d="M60 20 L92 36 V70 L60 86 L28 70 V36 Z" fill={mainFill} fillOpacity={0.42} stroke="currentColor" strokeOpacity={0.28} />
          <path d="M28 36 L60 52 L92 36" stroke="currentColor" strokeOpacity={0.32} />
          <path d="M60 52 V86" stroke="currentColor" strokeOpacity={0.32} />
          <polygon points="34,50 54,60 54,78 34,68" fill={accentFill} fillOpacity={0.9} />
          <path d="M38 60 H50" stroke="currentColor" strokeOpacity={0.35} />
        </>
      );

    case "thumbnail":
      return (
        <>
          <rect x={16} y={22} width={88} height={46} rx={6} fill={mainFill} fillOpacity={0.3} stroke="currentColor" strokeOpacity={0.22} />
          <rect x={22} y={28} width={40} height={34} rx={3} fill={accentFill} fillOpacity={0.72} />
          <path d="M36 38 L50 45 L36 52 Z" fill="currentColor" fillOpacity={0.85} />
          <path d="M68 32 H96" stroke="currentColor" strokeOpacity={0.32} />
          <path d="M68 40 H90" stroke="currentColor" strokeOpacity={0.2} />
          <path d="M68 48 H94" stroke="currentColor" strokeOpacity={0.2} />
          <circle cx={92} cy={58} r={4} fill={accentFill} fillOpacity={0.9} />
        </>
      );

    case "lain":
      return (
        <>
          <path d="M28 24 H78 A8 8 0 0 1 86 32 V56 A8 8 0 0 1 78 64 H46 L34 74 V64 H28 A8 8 0 0 1 20 56 V32 A8 8 0 0 1 28 24 Z" fill={mainFill} fillOpacity={0.34} stroke="currentColor" strokeOpacity={0.22} />
          <text x={46} y={52} fontSize={26} fontWeight={700} fill={accentFill} textAnchor="middle">?</text>
          <path d="M92 26 L94 30 L98 32 L94 34 L92 38 L90 34 L86 32 L90 30 Z" fill={accentFill} />
        </>
      );

    case "spanduk-flexi":
      return (
        <>
          <path d="M14 34 C30 28 50 40 70 34 C90 28 106 40 106 34 V58 C106 64 90 52 70 58 C50 64 30 52 14 58 Z" fill={mainFill} fillOpacity={0.48} stroke="currentColor" strokeOpacity={0.22} />
          <path d="M10 24 V70" stroke="currentColor" strokeOpacity={0.38} strokeWidth={2} />
          <path d="M110 24 V70" stroke="currentColor" strokeOpacity={0.38} strokeWidth={2} />
          <circle cx={20} cy={36} r={2} fill={accentFill} />
          <circle cx={100} cy={36} r={2} fill={accentFill} />
          <path d="M30 44 H90" stroke="currentColor" strokeOpacity={0.3} />
          <path d="M36 50 H84" stroke="currentColor" strokeOpacity={0.2} />
        </>
      );

    case "poster-a3":
      return (
        <>
          <path d="M34 12 H78 L92 26 V78 H34 Z" fill={mainFill} fillOpacity={0.3} stroke="currentColor" strokeOpacity={0.22} />
          <path d="M78 12 V26 H92" stroke="currentColor" strokeOpacity={0.28} />
          <rect x={40} y={30} width={44} height={30} rx={2} fill={accentFill} fillOpacity={0.72} />
          <path d="M40 66 H78" stroke="currentColor" strokeOpacity={0.3} />
          <path d="M40 72 H68" stroke="currentColor" strokeOpacity={0.2} />
          <circle cx={96} cy={70} r={6} fill="currentColor" fillOpacity={0.15} stroke="currentColor" strokeOpacity={0.28} />
        </>
      );

    case "kartu-nama":
      return (
        <>
          <rect x={22} y={34} width={56} height={34} rx={4} fill={accentFill} fillOpacity={0.3} stroke="currentColor" strokeOpacity={0.2} />
          <rect x={40} y={24} width={58} height={36} rx={4} fill={mainFill} fillOpacity={0.52} stroke="currentColor" strokeOpacity={0.25} />
          <circle cx={52} cy={34} r={6} fill={accentFill} fillOpacity={0.9} />
          <path d="M64 30 H90" stroke="currentColor" strokeOpacity={0.4} />
          <path d="M64 36 H84" stroke="currentColor" strokeOpacity={0.25} />
          <path d="M48 50 H92" stroke="currentColor" strokeOpacity={0.2} />
          <path d="M48 56 H86" stroke="currentColor" strokeOpacity={0.2} />
        </>
      );

    case "stiker-vinyl":
      return (
        <>
          <path d="M35 17h50v42c0 8-6 14-14 14H35c-7 0-12-5-12-12V29c0-7 5-12 12-12Z" fill={mainFill} />
          <path d="M35 23h50v35c-8-1-12 3-13 12H35c-4 0-7-3-7-7V29c0-3 3-6 7-6Z" fill="none" stroke="currentColor" strokeDasharray="3 3" opacity={0.7} />
          <path d="m55 31 5 7 8-2-2 8 7 5-8 3-2 8-6-6-8 2 3-8-6-6 8-2Z" fill={accentFill} />
          <path d="M72 59v11c0-7 5-11 13-12" fill="currentColor" fillOpacity={0.22} />
        </>
      );

    case "x-banner":
      return (
        <>
          <path d="M32 78 88 28M88 78 32 28" opacity={0.5} />
          <rect x={28} y={18} width={64} height={40} rx={2} fill={mainFill} fillOpacity={0.68} />
          <path d="M40 32h40M40 41h30" stroke={accentFill} opacity={0.95} />
          <path d="M40 50h20" opacity={0.28} />
          <circle cx={32} cy={28} r={2} fill={accentFill} stroke="none" />
          <circle cx={88} cy={28} r={2} fill={accentFill} stroke="none" />
        </>
      );

    case "poster-a2":
      return (
        <>
          <path d="M34 13h52v63H34Z" fill={mainFill} fillOpacity={0.35} />
          <path d="M34 20h52" opacity={0.28} />
          <path d="m44 61 14-21 9 11 7-7 10 17" fill={accentFill} fillOpacity={0.9} />
          <circle cx={68} cy={32} r={4} fill={accentFill} opacity={0.95} />
          <rect x={26} y={72} width={68} height={6} rx={3} fill={accentFill} fillOpacity={0.65} />
        </>
      );

    case "kartu-pos":
      return (
        <>
          <rect x={22} y={24} width={76} height={50} rx={3} fill={mainFill} />
          <rect x={29} y={31} width={39} height={29} rx={2} fill={accentFill} />
          <circle cx={57} cy={37} r={4} fill="currentColor" fillOpacity={0.7} stroke="none" />
          <path d="m32 55 10-10 8 7 6-5 9 10" fill="currentColor" fillOpacity={0.7} stroke="none" />
          <rect x={77} y={31} width={13} height={13} rx={1} fill={accentFill} strokeDasharray="2 2" />
          <path d="M76 51h14M76 57h14M76 63h10" stroke="currentColor" opacity={0.7} />
        </>
      );

    case "stiker-label":
      return (
        <>
          <path d="M52 13h16v9H52Z" fill={accentFill} />
          <path
            d="M48 22h24l6 10v42a4 4 0 0 1-4 4H46a4 4 0 0 1-4-4V32Z"
            fill={mainFill}
            fillOpacity={0.38}
          />
          <rect x={44} y={42} width={32} height={20} rx={2} fill={accentFill} fillOpacity={0.88} />
          <path d="M50 49h20M50 55h14" opacity={0.5} />
          <circle cx={60} cy={70} r={2} opacity={0.45} />
        </>
      );

    case "foto-produk":
      return (
        <>
          <rect x={23} y={31} width={67} height={43} rx={5} fill={mainFill} />
          <path d="m37 31 5-9h24l5 9" fill={mainFill} />
          <circle cx={56} cy={52} r={15} fill="currentColor" fillOpacity={0.12} />
          <circle cx={56} cy={52} r={10} fill={accentFill} />
          <circle cx={56} cy={52} r={4} fill="currentColor" fillOpacity={0.75} stroke="none" />
          <path d="m98 22 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill={accentFill} stroke="none" />
          <path d="m98 53 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="currentColor" fillOpacity={0.6} stroke="none" />
        </>
      );

    case "desain-web":
      return (
        <>
          <rect x={13} y={13} width={67} height={45} rx={3} fill={mainFill} />
          <rect x={18} y={18} width={57} height={35} rx={1} fill="currentColor" fillOpacity={0.08} />
          <path d="M18 25h57" stroke="currentColor" opacity={0.55} />
          <circle cx={23} cy={21.5} r={1.3} fill={accentFill} stroke="none" />
          <circle cx={28} cy={21.5} r={1.3} fill="currentColor" fillOpacity={0.55} stroke="none" />
          <rect x={23} y={31} width={21} height={16} rx={1} fill={accentFill} />
          <path d="M49 33h20M49 38h16M49 43h19" stroke="currentColor" opacity={0.65} />
          <path d="M37 58v7M55 58v7M29 65h34" />
          <rect x={79} y={23} width={24} height={48} rx={4} fill={accentFill} />
          <rect x={82} y={28} width={18} height={36} rx={2} fill="currentColor" fillOpacity={0.12} />
          <path d="M86 35h10M86 40h10M86 45h7" stroke="currentColor" opacity={0.75} />
          <circle cx={91} cy={67} r={1.5} fill="currentColor" stroke="none" />
        </>
      );

    case "copywriting":
      return (
        <>
          <path d="M26 14h50l14 14v50H26Z" fill={mainFill} fillOpacity={0.32} />
          <path d="M76 14v14h14" />
          <path d="M36 38h44M36 47h44M36 56h30" stroke={accentFill} opacity={0.95} />
          <path d="M36 65h20" opacity={0.28} />
          <path d="m70 70 22-22 6 6-22 22-8 2Z" fill={accentFill} fillOpacity={0.95} />
          <path d="m92 48 6 6" stroke={accentFill} />
        </>
      );

    case "kaos-dtf":
      return (
        <>
          <path
            d="M44 16 30 23 20 38l10 7 6-7v34h48V38l6 7 10-7-10-15-14-7-8 6H52Z"
            fill={mainFill}
            fillOpacity={0.42}
          />
          <path d="M52 22c3 5 7 7 8 7s5-2 8-7" opacity={0.5} />
          <rect x={46} y={42} width={28} height={24} rx={2} fill={accentFill} fillOpacity={0.72} strokeDasharray="4 4" opacity={0.9} />
          <path d="m54 54 6-6 6 6-6 6Z" fill={mainFill} fillOpacity={0.95} />
          <path d="m30 38-6 7" opacity={0.45} />
          <path d="M90 38l6 7" opacity={0.45} />
        </>
      );

    default:
      return (
        <>
          <rect x={30} y={16} width={54} height={60} rx={3} fill={mainFill} fillOpacity={0.38} />
          <path d="M42 32h30M42 42h30M42 52h20" stroke={accentFill} opacity={0.95} />
          <path d="m78 60 12-12 5 5-12 12-7 2Z" fill={accentFill} fillOpacity={0.95} />
        </>
      );
  }
}

export function ProductIllustration({
  service,
  className = "h-28 w-full",
}: {
  service: { id: string };
  className?: string;
}) {
  const palette = PALETTES[service.id] ?? PALETTES.default;
  const mainFill = palette.main;
  const accentFill = palette.accent;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 90"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} catalog-service-art`}
    >
      <g className="catalog-service-art__shape" vectorEffect="non-scaling-stroke">
        {artwork(service.id, mainFill, accentFill)}
      </g>
    </svg>
  );
}
