/**
 * Dedicated Designer Engine for in.torma Studio.
 * Unifies canvas/DPI/bleed calculation, color harmony generation,
 * open-source creative app registry, and safe embedded browser allowlist.
 */
import { hexToCmyk } from './cmyk-convert';
import { checkColorContrast } from './color-contrast';

export type AppCategory = 'Raster' | 'Vektor' | 'Diagram' | 'Warna' | 'Foto' | 'Font' | 'Utilitas';

export interface DesignerWebApp {
  id: string;
  name: string;
  url: string;
  category: AppCategory;
  license: string;
  embeddable: boolean;
  tagline: string;
  accent: string;
}

/** Open-source & free-to-use creative apps curated for print/digital designers. */
export const DESIGNER_APPS: readonly DesignerWebApp[] = [
  {
    id: 'photopea',
    name: 'Photopea',
    url: 'https://www.photopea.com',
    category: 'Raster',
    license: 'Gratis Web (PSD/AI/XD)',
    embeddable: true,
    tagline: 'Alternatif Photoshop langsung di browser, buka file PSD/AI/PDF.',
    accent: '#18a497',
  },
  {
    id: 'excalidraw',
    name: 'Excalidraw',
    url: 'https://excalidraw.com',
    category: 'Diagram',
    license: 'MIT Open Source',
    embeddable: true,
    tagline: 'Papan sketsa wireframe, brief layout, dan alur kerja desain.',
    accent: '#6965db',
  },
  {
    id: 'diagrams',
    name: 'draw.io',
    url: 'https://app.diagrams.net/?embed=0&ui=dark',
    category: 'Diagram',
    license: 'Apache-2.0 Open Source',
    embeddable: true,
    tagline: 'Editor diagram, denah event, & bagan produksi gratis.',
    accent: '#f08705',
  },
  {
    id: 'penpot',
    name: 'Penpot',
    url: 'https://design.penpot.app',
    category: 'Vektor',
    license: 'MPL-2.0 Open Source',
    embeddable: false,
    tagline: 'Alternatif Figma 100% open-source berbasis SVG standar.',
    accent: '#31efb8',
  },
  {
    id: 'svgrepo',
    name: 'SVG Repo',
    url: 'https://www.svgrepo.com',
    category: 'Vektor',
    license: 'CC0 / MIT / Apache',
    embeddable: false,
    tagline: '500.000+ ikon & vektor SVG gratis siap pakai.',
    accent: '#60a5fa',
  },
  {
    id: 'openclipart',
    name: 'Openclipart',
    url: 'https://openclipart.org',
    category: 'Vektor',
    license: 'Public Domain (CC0)',
    embeddable: false,
    tagline: 'Ribuan clipart vektor bebas royalti untuk cetak komersial.',
    accent: '#fb923c',
  },
  {
    id: 'squoosh',
    name: 'Squoosh',
    url: 'https://squoosh.app',
    category: 'Utilitas',
    license: 'Apache-2.0 Open Source',
    embeddable: false,
    tagline: 'Kompres & konversi PNG/JPG/WebP tanpa menurunkan kualitas.',
    accent: '#f472b6',
  },
  {
    id: 'coolors',
    name: 'Coolors',
    url: 'https://coolors.co/generate',
    category: 'Warna',
    license: 'Gratis Web',
    embeddable: false,
    tagline: 'Generator palet warna cepat & cek kontras brand.',
    accent: '#38bdf8',
  },
  {
    id: 'fontshare',
    name: 'Fontshare',
    url: 'https://www.fontshare.com',
    category: 'Font',
    license: 'Free Commercial Fonts',
    embeddable: false,
    tagline: 'Koleksi font modern gratis untuk kebutuhan komersial.',
    accent: '#a78bfa',
  },
  {
    id: 'googlefonts',
    name: 'Google Fonts',
    url: 'https://fonts.google.com',
    category: 'Font',
    license: 'OFL Open Source',
    embeddable: false,
    tagline: 'Tipografi open-source terlengkap untuk cetak & web.',
    accent: '#34d399',
  },
  {
    id: 'unsplash',
    name: 'Unsplash',
    url: 'https://unsplash.com',
    category: 'Foto',
    license: 'Free High-Res',
    embeddable: false,
    tagline: 'Foto resolusi tinggi bebas pakai untuk poster & mockup.',
    accent: '#e5e7eb',
  },
  {
    id: 'pexels',
    name: 'Pexels',
    url: 'https://www.pexels.com',
    category: 'Foto',
    license: 'Free Commercial',
    embeddable: false,
    tagline: 'Stok foto & video komersial gratis tanpa watermark.',
    accent: '#10b981',
  },
];

export interface CanvasPreset {
  id: string;
  label: string;
  widthCm: number;
  heightCm: number;
  bleedMm: number;
  safeMm: number;
  recommendedDpi: number;
}

export const DESIGNER_CANVAS_PRESETS: readonly CanvasPreset[] = [
  { id: 'kartu_nama', label: 'Kartu Nama', widthCm: 9, heightCm: 5.5, bleedMm: 3, safeMm: 4, recommendedDpi: 300 },
  { id: 'a4', label: 'Flyer / Poster A4', widthCm: 21, heightCm: 29.7, bleedMm: 3, safeMm: 5, recommendedDpi: 300 },
  { id: 'a3plus', label: 'Lembar A3+ Stiker', widthCm: 32.5, heightCm: 48.5, bleedMm: 2, safeMm: 5, recommendedDpi: 300 },
  { id: 'x_banner', label: 'X-Banner 60×160', widthCm: 60, heightCm: 160, bleedMm: 5, safeMm: 20, recommendedDpi: 120 },
  { id: 'spanduk_3x1', label: 'Spanduk 300×100', widthCm: 300, heightCm: 100, bleedMm: 40, safeMm: 50, recommendedDpi: 100 },
  { id: 'ig_feed', label: 'IG Feed (1080×1350)', widthCm: 9.14, heightCm: 11.43, bleedMm: 0, safeMm: 5, recommendedDpi: 300 },
];

export function computeDesignerCanvas(input: {
  widthCm: number;
  heightCm: number;
  bleedMm: number;
  safeMm: number;
  dpi: number;
}): {
  canvasWidthCm: number;
  canvasHeightCm: number;
  safeWidthCm: number;
  safeHeightCm: number;
  pixelWidth: number;
  pixelHeight: number;
  aspectRatio: string;
} {
  const w = Math.max(1, Number(input.widthCm) || 1);
  const h = Math.max(1, Number(input.heightCm) || 1);
  const bleedCm = Math.max(0, Number(input.bleedMm) || 0) / 10;
  const safeCm = Math.max(0, Number(input.safeMm) || 0) / 10;
  const dpi = Math.max(36, Math.min(600, Number(input.dpi) || 300));

  const canvasWidthCm = Number((w + bleedCm * 2).toFixed(2));
  const canvasHeightCm = Number((h + bleedCm * 2).toFixed(2));
  const safeWidthCm = Number(Math.max(0.5, w - safeCm * 2).toFixed(2));
  const safeHeightCm = Number(Math.max(0.5, h - safeCm * 2).toFixed(2));
  const pixelWidth = Math.round((canvasWidthCm / 2.54) * dpi);
  const pixelHeight = Math.round((canvasHeightCm / 2.54) * dpi);

  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const wr = Math.round(w * 10);
  const hr = Math.round(h * 10);
  const g = gcd(wr, hr) || 1;
  return {
    canvasWidthCm,
    canvasHeightCm,
    safeWidthCm,
    safeHeightCm,
    pixelWidth,
    pixelHeight,
    aspectRatio: `${wr / g}:${hr / g}`,
  };
}

function clamp(n: number, min = 0, max = 255): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export interface PaletteSwatch {
  role: string;
  hex: string;
  cmykLabel: string;
  contrastOnDark: number;
  contrastOnLight: number;
}

export function generateDesignerPalette(baseHex: string): PaletteSwatch[] {
  const clean = String(baseHex ?? '').trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const valid = /^[0-9a-f]{6}$/i.test(full) ? full : 'f97316';
  const r = parseInt(valid.slice(0, 2), 16);
  const g = parseInt(valid.slice(2, 4), 16);
  const b = parseInt(valid.slice(4, 6), 16);
  const [h, s, l] = rgbToHsl(r, g, b);

  const raw: Array<{ role: string; hex: string }> = [
    { role: 'Utama', hex: `#${valid.toLowerCase()}` },
    { role: 'Komplementer', hex: hslToHex(h + 180, s, l) },
    { role: 'Analog Kiri', hex: hslToHex(h - 30, s, l) },
    { role: 'Analog Kanan', hex: hslToHex(h + 30, s, l) },
    { role: 'Terang (Tint)', hex: hslToHex(h, Math.min(1, s * 0.85), Math.min(0.88, l + 0.25)) },
    { role: 'Gelap (Shade)', hex: hslToHex(h, s, Math.max(0.16, l - 0.24)) },
  ];

  return raw.map((item) => {
    const { cmyk } = hexToCmyk(item.hex);
    return {
      role: item.role,
      hex: item.hex,
      cmykLabel: `C${cmyk.c} M${cmyk.m} Y${cmyk.y} K${cmyk.k}`,
      contrastOnDark: checkColorContrast(item.hex, '#09090b').ratio,
      contrastOnLight: checkColorContrast(item.hex, '#ffffff').ratio,
    };
  });
}

export function isAllowedEmbedUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    return DESIGNER_APPS.some((app) => {
      if (!app.embeddable) return false;
      const allowedHost = new URL(app.url).hostname;
      return u.hostname === allowedHost || u.hostname.endsWith(`.${allowedHost}`);
    });
  } catch {
    return false;
  }
}
