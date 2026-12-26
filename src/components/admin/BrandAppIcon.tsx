import React from 'react';
import {
  siCoreldraw,
  siDiagramsdotnet,
  siExcalidraw,
  siFigma,
  siGimp,
  siGoogle,
  siGooglefonts,
  siInkscape,
  siKrita,
  siPenpot,
  siPexels,
  siPhotopea,
  siPinterest,
  siUnsplash,
} from 'simple-icons';

interface SimpleIconDef {
  title: string;
  hex: string;
  path: string;
}

const SIMPLE_ICON_MAP: Record<string, { icon: SimpleIconDef; bg?: string; fg?: string }> = {
  coreldraw: { icon: siCoreldraw, bg: '#132a13', fg: '#70e000' },
  figma: { icon: siFigma, bg: '#1e1e24', fg: '#f24e1e' },
  inkscape: { icon: siInkscape, bg: '#18181b', fg: '#ffffff' },
  inkscape_pc: { icon: siInkscape, bg: '#18181b', fg: '#ffffff' },
  krita: { icon: siKrita, bg: '#0c2333', fg: '#3babff' },
  gimp: { icon: siGimp, bg: '#26221e', fg: '#e5d5c5' },
  penpot: { icon: siPenpot, bg: '#0f1f1c', fg: '#31efb8' },
  google: { icon: siGoogle, bg: '#ffffff', fg: '#4285f4' },
  google_png: { icon: siGoogle, bg: '#052e16', fg: '#34a853' },
  googlefonts: { icon: siGooglefonts, bg: '#1f1608', fg: '#f59e0b' },
  unsplash: { icon: siUnsplash, bg: '#18181b', fg: '#ffffff' },
  pexels: { icon: siPexels, bg: '#042f2e', fg: '#05a081' },
  pinterest: { icon: siPinterest, bg: '#2a080c', fg: '#e60023' },
  excalidraw: { icon: siExcalidraw, bg: '#1a1930', fg: '#8f8bff' },
  photopea: { icon: siPhotopea, bg: '#0b2624', fg: '#18a497' },
  diagrams: { icon: siDiagramsdotnet, bg: '#2b1804', fg: '#f08705' },
};

/** Official-style crisp vector app badges for icons not bundled in CC0 simple-icons. */
function CustomBrandMark({ id, className }: { id: string; className: string }) {
  if (id === 'photoshop') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#001E36" />
        <rect x="2" y="2" width="60" height="60" rx="12" fill="none" stroke="#31A8FF" strokeWidth="3" strokeOpacity="0.65" />
        <text x="32" y="42" textAnchor="middle" fill="#31A8FF" fontFamily="Arial, Helvetica, sans-serif" fontSize="29" fontWeight="800" letterSpacing="-1">Ps</text>
      </svg>
    );
  }
  if (id === 'illustrator') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#330000" />
        <rect x="2" y="2" width="60" height="60" rx="12" fill="none" stroke="#FF9A00" strokeWidth="3" strokeOpacity="0.65" />
        <text x="32" y="42" textAnchor="middle" fill="#FF9A00" fontFamily="Arial, Helvetica, sans-serif" fontSize="29" fontWeight="800" letterSpacing="-1">Ai</text>
      </svg>
    );
  }
  if (id === 'indesign') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#49021F" />
        <rect x="2" y="2" width="60" height="60" rx="12" fill="none" stroke="#FF3366" strokeWidth="3" strokeOpacity="0.65" />
        <text x="32" y="42" textAnchor="middle" fill="#FF3366" fontFamily="Arial, Helvetica, sans-serif" fontSize="29" fontWeight="800" letterSpacing="-1">Id</text>
      </svg>
    );
  }
  if (id === 'canva') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="canvaGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#00C4CC" />
            <stop offset="100%" stopColor="#7D2AE8" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#canvaGrad)" />
        <text x="32" y="38" textAnchor="middle" fill="#FFFFFF" fontFamily="Georgia, serif" fontSize="16" fontStyle="italic" fontWeight="700">Canva</text>
      </svg>
    );
  }
  if (id === 'vscode') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#0B192C" />
        <path d="M46 12L21 31l-9-7-4 3 8 5-8 5 4 3 9-7 25 19 10-5V17L46 12zm0 11v18L31 32l15-9z" fill="#23A9F2" />
        <path d="M46 12l10 5v30l-10 5V12z" fill="#007ACC" />
      </svg>
    );
  }
  if (id === 'figma') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#1E1E24" />
        <circle cx="38" cy="32" r="7" fill="#1ABCFE" />
        <path d="M19 46a7 7 0 0 1 7-7h7v7a7 7 0 1 1-14 0z" fill="#0ACF83" />
        <path d="M33 11v14h7a7 7 0 1 0 0-14h-7z" fill="#FF7262" />
        <path d="M19 18a7 7 0 0 0 7 7h7V11h-7a7 7 0 0 0-7 7z" fill="#F24E1E" />
        <path d="M19 32a7 7 0 0 0 7 7h7V25h-7a7 7 0 0 0-7 7z" fill="#A259FF" />
      </svg>
    );
  }
  if (id === 'svgomg') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#062830" />
        <circle cx="32" cy="32" r="21" fill="none" stroke="#00BCD4" strokeWidth="4" strokeDasharray="10 6" />
        <text x="32" y="38" textAnchor="middle" fill="#00E5FF" fontFamily="monospace" fontSize="15" fontWeight="800">SVG</text>
      </svg>
    );
  }
  if (id === 'svgrepo') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#10203A" />
        <path d="M32 14L48 23v18L32 50 16 41V23l16-9z" fill="none" stroke="#60A5FA" strokeWidth="4" />
        <circle cx="32" cy="32" r="6" fill="#93C5FD" />
      </svg>
    );
  }
  if (id === 'openclipart') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#2A1708" />
        <path d="M20 44c6-20 18-24 26-22-4 14-12 22-26 22z" fill="#FB923C" />
        <circle cx="44" cy="20" r="4" fill="#FDE68A" />
      </svg>
    );
  }
  if (id === 'squoosh') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#2B0E20" />
        <path d="M18 36c0-10 8-18 14-18s14 8 14 18a14 14 0 0 1-28 0z" fill="#F472B6" />
        <circle cx="27" cy="33" r="3" fill="#FFFFFF" />
        <circle cx="37" cy="33" r="3" fill="#FFFFFF" />
      </svg>
    );
  }
  if (id === 'coolors') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#18181B" />
        <rect x="8" y="14" width="10" height="36" rx="3" fill="#F43F5E" />
        <rect x="20" y="14" width="10" height="36" rx="3" fill="#F59E0B" />
        <rect x="32" y="14" width="10" height="36" rx="3" fill="#10B981" />
        <rect x="44" y="14" width="10" height="36" rx="3" fill="#3B82F6" />
      </svg>
    );
  }
  if (id === 'fontshare') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#1E1433" />
        <text x="32" y="43" textAnchor="middle" fill="#C4B5FD" fontFamily="Georgia, serif" fontSize="34" fontWeight="700">F</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#27272A" />
      <text x="32" y="38" textAnchor="middle" fill="#F4F4F5" fontFamily="monospace" fontSize="18" fontWeight="700">
        {id.slice(0, 2).toUpperCase()}
      </text>
    </svg>
  );
}

/**
 * Crisp inline brand icon for Studio Desainer apps & search engines.
 * Uses CC0 `simple-icons` vector paths (offline-safe, zero CDN dependency)
 * plus authentic multi-color vector marks for Adobe/Canva/VS Code/Figma.
 */
export function BrandAppIcon({ id, className = 'size-10' }: { id: string; className?: string }) {
  // Always use the full multi-color mark for Figma & Adobe/Canva/VS Code
  if (
    id === 'figma' ||
    id === 'photoshop' ||
    id === 'illustrator' ||
    id === 'indesign' ||
    id === 'canva' ||
    id === 'vscode' ||
    id === 'svgomg' ||
    id === 'svgrepo' ||
    id === 'openclipart' ||
    id === 'squoosh' ||
    id === 'coolors' ||
    id === 'fontshare'
  ) {
    return <CustomBrandMark id={id} className={`shrink-0 rounded-xl shadow-sm ${className}`} />;
  }

  const entry = SIMPLE_ICON_MAP[id];
  if (entry) {
    const bg = entry.bg ?? '#18181b';
    const fg = entry.fg ?? `#${entry.icon.hex}`;
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-white/10 shadow-sm ${className}`}
        style={{ backgroundColor: bg }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill={fg}>
          <path d={entry.icon.path} />
        </svg>
      </span>
    );
  }

  return <CustomBrandMark id={id} className={`shrink-0 rounded-xl shadow-sm ${className}`} />;
}
