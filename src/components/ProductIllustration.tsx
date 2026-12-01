import type { ReactNode } from "react";

type ArtPalette = { main: string; accent: string };

const PALETTES: Record<string, ArtPalette> = {
  logo: { main: "#34D399", accent: "#F472B6" },
  poster: { main: "#FB7185", accent: "#FDE047" },
  feed: { main: "#C084FC", accent: "#FDBA74" },
  kemasan: { main: "#2DD4BF", accent: "#FACC15" },
  thumbnail: { main: "#F59E0B", accent: "#A78BFA" },
  lain: { main: "#38BDF8", accent: "#F472B6" },
  "spanduk-flexi": { main: "#FB923C", accent: "#FDE047" },
  "poster-a3": { main: "#F43F5E", accent: "#FDE047" },
  "kartu-nama": { main: "#38BDF8", accent: "#F0ABFC" },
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
          <rect x={24} y={14} width={72} height={62} rx={4} fill="currentColor" fillOpacity={0.05} />
          <path d="m60 23 17 30H68l-8-15-8 15H43Z" fill={mainFill} />
          <path d="M55 44h10l5 9H50Z" fill={accentFill} />
          <path d="M39 62h8M56 62h8M73 62h8" stroke={accentFill} strokeWidth={3} />
        </>
      );

    case "poster":
      return (
        <>
          <rect x={23} y={11} width={74} height={64} rx={2} fill={mainFill} fillOpacity={0.38} />
          <path d="M31 63 50 39 63 52 72 43 89 63Z" fill={accentFill} fillOpacity={0.86} />
          <circle cx={77} cy={26} r={6} fill={accentFill} opacity={0.95} />
          <path d="M31 69h58" opacity={0.35} />
          <path d="M23 19h74" opacity={0.2} />
        </>
      );

    case "feed":
      return (
        <>
          <rect x={24} y={16} width={72} height={58} rx={4} fill="currentColor" fillOpacity={0.05} />
          <rect x={30} y={23} width={25} height={20} rx={2} fill={mainFill} />
          <rect x={65} y={23} width={25} height={20} rx={2} fill={accentFill} />
          <rect x={30} y={48} width={25} height={20} rx={2} fill={accentFill} />
          <rect x={65} y={48} width={25} height={20} rx={2} fill={mainFill} />
          <circle cx={42.5} cy={32} r={4} fill="currentColor" fillOpacity={0.65} stroke="none" />
          <path d="m67 39 7-8 8 8Z" fill="currentColor" fillOpacity={0.65} stroke="none" />
        </>
      );

    case "kemasan":
      return (
        <>
          <path d="M60 13 94 30v34L60 81 26 64V30Z" fill={mainFill} fillOpacity={0.62} />
          <path d="M26 30 60 47 94 30" />
          <path d="M60 47v34" />
          <path d="M26 47 60 64 94 47" opacity={0.45} />
          <path d="m44 55 16-6 16 6v10l-16 6-16-6Z" fill={accentFill} fillOpacity={0.95} />
          <path d="M52 60h16" opacity={0.5} />
        </>
      );

    case "thumbnail":
      return (
        <>
          <rect x={17} y={20} width={86} height={50} rx={5} fill={mainFill} fillOpacity={0.62} />
          <path d="M17 32h86M17 58h86" opacity={0.18} />
          <path d="M52 33 75 45 52 57Z" fill={accentFill} fillOpacity={0.95} />
          <path d="m28 14 4 5M92 14l-4 5" opacity={0.5} />
          <path d="M48 76h24" opacity={0.35} />
        </>
      );

    case "lain":
      return (
        <>
          <path
            d="M28 18h56a8 8 0 0 1 8 8v29a8 8 0 0 1-8 8H57L41 76V63h-13a8 8 0 0 1-8-8V26a8 8 0 0 1 8-8Z"
            fill={mainFill}
            fillOpacity={0.38}
          />
          <path d="M50 33a10 10 0 1 1 14 9c-4 3-5 5-5 9" stroke={accentFill} />
          <circle cx={59} cy={58} r={1.7} fill="currentColor" stroke="none" />
          <path d="M95 13v11M89.5 18.5h11" stroke={accentFill} opacity={0.8} />
          <path d="M20 74h10" opacity={0.35} />
        </>
      );

    case "spanduk-flexi":
      return (
        <>
          <path
            d="M20 22c14 6 28-6 42 0s28 6 38 0v34c-10 6-24-6-38 0s-28-6-42 0Z"
            fill={mainFill}
            fillOpacity={0.66}
          />
          <path d="M16 13v64M104 13v64" opacity={0.55} />
          <circle cx={27} cy={30} r={1.7} fill={accentFill} stroke="none" />
          <circle cx={93} cy={30} r={1.7} fill={accentFill} stroke="none" />
          <path d="M40 41h40M40 50h28" opacity={0.42} />
          <path d="M40 59h18" opacity={0.25} />
        </>
      );

    case "poster-a3":
      return (
        <>
          <path d="M30 12h46l14 14v52H30Z" fill={mainFill} fillOpacity={0.32} />
          <path d="M76 12v14h14" />
          <rect x={38} y={34} width={34} height={24} rx={2} fill={accentFill} fillOpacity={0.62} />
          <path d="m38 51 10-9 7 6 6-5 11 11" fill={mainFill} fillOpacity={0.92} />
          <circle cx={65} cy={40} r={2.5} fill={accentFill} />
          <path d="M38 66h34" opacity={0.35} />
          <path d="M38 72h22" opacity={0.2} />
        </>
      );

    case "kartu-nama":
      return (
        <>
          <rect x={22} y={25} width={60} height={42} rx={3} fill={accentFill} fillOpacity={0.28} opacity={0.8} />
          <rect x={38} y={18} width={62} height={44} rx={3} fill={mainFill} fillOpacity={0.72} />
          <circle cx={54} cy={35} r={6} fill={accentFill} />
          <path d="M66 31h26M66 38h18" opacity={0.55} />
          <path d="M46 51h48" opacity={0.3} />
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
