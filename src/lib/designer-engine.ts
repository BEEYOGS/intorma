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
    embeddable: false,
    tagline: 'Editor diagram, denah event, & bagan produksi gratis (buka tab baru).',
    accent: '#f08705',
  },
  {
    id: 'svgomg',
    name: 'SVGOMG',
    url: 'https://svgomg.net',
    category: 'Utilitas',
    license: 'MIT Open Source',
    embeddable: true,
    tagline: 'Optimizer SVG open-source untuk merapikan file vektor sebelum cetak/web.',
    accent: '#00bcd4',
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
    id: 'inkscape',
    name: 'Inkscape',
    url: 'https://inkscape.org',
    category: 'Vektor',
    license: 'GPLv2+ Open Source',
    embeddable: false,
    tagline: 'Editor vektor desktop standar industri (alternatif CorelDRAW/AI).',
    accent: '#e2e8f0',
  },
  {
    id: 'krita',
    name: 'Krita',
    url: 'https://krita.org',
    category: 'Raster',
    license: 'GPLv3 Open Source',
    embeddable: false,
    tagline: 'Software ilustrasi & digital painting open-source dengan CMYK native.',
    accent: '#38bdf8',
  },
  {
    id: 'gimp',
    name: 'GIMP',
    url: 'https://www.gimp.org',
    category: 'Raster',
    license: 'GPLv3 Open Source',
    embeddable: false,
    tagline: 'Editor foto & manipulasi raster gratis lintas OS.',
    accent: '#94a3b8',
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

export interface InternalStudioTool {
  id: string;
  label: string;
  href: string;
  description: string;
  badge: string;
}

/** All built-in creative tools already available inside in.torma. */
export const INTERNAL_STUDIO_TOOLS: readonly InternalStudioTool[] = [
  { id: 'core-engine', label: 'in.torma Core Engine', href: '/admin/core-engine', description: 'Simulasi gamut warna culori (OKLCH/Delta-E), smart quote, & readiness score.', badge: 'Engine' },
  { id: 'stiker', label: 'Alat Stiker & Label', href: '/admin/stiker', description: 'Generator stiker nama, label undangan & price tag siap cetak.', badge: 'PDF/SVG' },
  { id: 'gambar', label: 'Alat Gambar & AI', href: '/admin/gambar', description: 'Edit, kompres, tingkatkan resolusi, & hapus latar gambar.', badge: 'Raster' },
  { id: 'batch', label: 'Batch Jersey & Roster', href: '/admin/batch', description: 'Generate nama punggung, nomor, & ID card massal dari CSV/Excel.', badge: 'Batch' },
  { id: 'qr', label: 'QR & Barcode', href: '/admin/qr', description: 'Buat QR presensi, label SKU, & barcode Code 128.', badge: 'Kode' },
  { id: 'tools', label: 'Studio Desain (Imposition)', href: '/admin/tools', description: 'Konversi satuan, mata ayam, imposition, & preflight cetak.', badge: 'Cetak' },
  { id: 'konversi-data', label: 'Konversi Data', href: '/admin/konversi-data', description: 'Ubah Excel, CSV, JSON, HTML & Markdown untuk produksi.', badge: 'Data' },
  { id: 'fisika', label: 'Lab Fisika Cetak', href: '/admin/fisika', description: 'Estimasi gulungan, tinta, waktu kering, & berat kertas.', badge: 'Lab' },
  { id: 'studio', label: 'Studio & SPK', href: '/admin/studio', description: 'Brief desain, verifikasi file Drive, & pengajuan SPK.', badge: 'SPK' },
];

export function assessPrintDpi(widthCm: number, dpi: number): {
  status: 'Bagus' | 'Cukup' | 'Kurang';
  note: string;
} {
  const safeDpi = Math.max(1, Number(dpi) || 0);
  const largeFormat = widthCm >= 50;
  if (largeFormat) {
    if (safeDpi >= 100) return { status: 'Bagus', note: 'Tajam untuk spanduk/banner jarak pandang ≥ 1 m.' };
    if (safeDpi >= 72) return { status: 'Cukup', note: 'Aman untuk baliho/outdoor jarak pandang ≥ 2 m.' };
    return { status: 'Kurang', note: 'Naikkan minimal 72–120 DPI agar teks tidak pecah.' };
  }
  if (safeDpi >= 300) return { status: 'Bagus', note: 'Standar cetak offset/digital presisi jarak dekat.' };
  if (safeDpi >= 200) return { status: 'Cukup', note: 'Masih layak untuk flyer/poster, idealnya 300 DPI.' };
  return { status: 'Kurang', note: 'Berisiko blur saat cetak kecil. Gunakan 300 DPI.' };
}

export function buildCanvasSpecSvg(input: {
  label: string;
  widthCm: number;
  heightCm: number;
  bleedMm: number;
  safeMm: number;
  dpi: number;
}): string {
  const c = computeDesignerCanvas(input);
  const ratio = c.canvasWidthCm / Math.max(0.1, c.canvasHeightCm);
  const drawW = ratio >= 1 ? 520 : Math.max(160, Math.round(320 * ratio));
  const drawH = ratio >= 1 ? Math.max(160, Math.round(520 / ratio)) : 320;
  const ox = Math.round((800 - drawW) / 2);
  const oy = Math.round((560 - drawH) / 2);
  const bleedPx = Math.max(8, Math.round((input.bleedMm / 10 / Math.max(1, c.canvasWidthCm)) * drawW));
  const safePx = Math.max(16, Math.round(((input.bleedMm + input.safeMm) / 10 / Math.max(1, c.canvasWidthCm)) * drawW));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <rect width="800" height="600" fill="#09090b"/>
  <text x="400" y="42" font-family="Arial,sans-serif" font-size="22" font-weight="700" text-anchor="middle" fill="#f4f4f5">TEMPLATE KANVAS — ${input.label}</text>
  <text x="400" y="68" font-family="monospace" font-size="13" text-anchor="middle" fill="#a1a1aa">Kanvas ${c.canvasWidthCm}×${c.canvasHeightCm} cm · ${c.pixelWidth}×${c.pixelHeight} px · ${input.dpi} DPI</text>
  <rect x="${ox}" y="${oy}" width="${drawW}" height="${drawH}" fill="#18181b" stroke="#f97316" stroke-width="2"/>
  <rect x="${ox + bleedPx}" y="${oy + bleedPx}" width="${Math.max(40, drawW - bleedPx * 2)}" height="${Math.max(40, drawH - bleedPx * 2)}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="8 6"/>
  <rect x="${ox + safePx}" y="${oy + safePx}" width="${Math.max(20, drawW - safePx * 2)}" height="${Math.max(20, drawH - safePx * 2)}" fill="none" stroke="#22c55e" stroke-width="2" stroke-dasharray="4 4"/>
  <text x="400" y="556" font-family="monospace" font-size="12" text-anchor="middle" fill="#f97316">Oranye: Bleed (+${input.bleedMm} mm)</text>
  <text x="400" y="576" font-family="monospace" font-size="12" text-anchor="middle" fill="#22c55e">Biru: Potong (${input.widthCm}×${input.heightCm} cm) · Hijau: Area Aman (${c.safeWidthCm}×${c.safeHeightCm} cm)</text>
</svg>`;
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

export interface SearchEngineItem {
  id: string;
  label: string;
  buildUrl: (query: string) => string;
  accent: string;
  hint: string;
}

export const DESIGNER_SEARCH_ENGINES: readonly SearchEngineItem[] = [
  {
    id: 'google',
    label: 'Google Web',
    buildUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    accent: '#4285f4',
    hint: 'Cari referensi, tutorial, & download aset',
  },
  {
    id: 'google_png',
    label: 'Google PNG Transparan',
    buildUrl: (q) =>
      `https://www.google.com/search?tbm=isch&tbs=ic:trans&q=${encodeURIComponent(`${q} png transparent`)}`,
    accent: '#34a853',
    hint: 'Filter gambar latar transparan otomatis',
  },
  {
    id: 'svgrepo',
    label: 'SVG Repo',
    buildUrl: (q) => `https://www.svgrepo.com/vectors/${encodeURIComponent(q.replace(/\s+/g, '-'))}/`,
    accent: '#60a5fa',
    hint: 'Ikon & vektor SVG open-source',
  },
  {
    id: 'unsplash',
    label: 'Unsplash',
    buildUrl: (q) => `https://unsplash.com/s/photos/${encodeURIComponent(q.replace(/\s+/g, '-'))}`,
    accent: '#e4e4e7',
    hint: 'Foto HD bebas royalti',
  },
  {
    id: 'pexels',
    label: 'Pexels',
    buildUrl: (q) => `https://www.pexels.com/search/${encodeURIComponent(q)}/`,
    accent: '#10b981',
    hint: 'Stok foto komersial gratis',
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    buildUrl: (q) => `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(q)}`,
    accent: '#ef4444',
    hint: 'Inspirasi layout & moodboard',
  },
  {
    id: 'googlefonts',
    label: 'Google Fonts',
    buildUrl: (q) => `https://fonts.google.com/?query=${encodeURIComponent(q)}`,
    accent: '#f59e0b',
    hint: 'Tipografi open-source OFL',
  },
];

export const DESIGNER_SEARCH_CHIPS: readonly string[] = [
  'badge promo png',
  'mockup spanduk outdoor',
  'background gelap abstrak',
  'ikon whatsapp vector svg',
  'stiker label kopi',
  'font display bold',
  'ribbon diskon merah',
  'frame undangan emas',
];

export interface DesktopDesignApp {
  id: string;
  name: string;
  shortCode: string;
  protocol: string;
  scheme: string;
  color: string;
  bg: string;
  category: string;
  defaultExePath: string;
  nativeProtocol: boolean;
  note: string;
}

/**
 * Desktop apps commonly installed on a print/design studio PC.
 * Apps with `nativeProtocol: true` register their own URL handler when installed.
 * Other apps work immediately after running the generated Windows `.reg` setup once.
 */
export const DESKTOP_DESIGN_APPS: readonly DesktopDesignApp[] = [
  {
    id: 'photoshop',
    name: 'Adobe Photoshop',
    shortCode: 'Ps',
    protocol: 'photoshop://',
    scheme: 'photoshop',
    color: '#31a8ff',
    bg: '#001e36',
    category: 'Raster',
    defaultExePath: 'C:\\Program Files\\Adobe\\Adobe Photoshop 2024\\Photoshop.exe',
    nativeProtocol: false,
    note: 'Butuh file Setup Protokol (.reg) 1× di PC desainer.',
  },
  {
    id: 'illustrator',
    name: 'Adobe Illustrator',
    shortCode: 'Ai',
    protocol: 'illustrator://',
    scheme: 'illustrator',
    color: '#ff9a00',
    bg: '#330000',
    category: 'Vektor',
    defaultExePath: 'C:\\Program Files\\Adobe\\Adobe Illustrator 2024\\Support Files\\Contents\\Windows\\Illustrator.exe',
    nativeProtocol: false,
    note: 'Butuh file Setup Protokol (.reg) 1× di PC desainer.',
  },
  {
    id: 'coreldraw',
    name: 'CorelDRAW',
    shortCode: 'Cdr',
    protocol: 'coreldraw://',
    scheme: 'coreldraw',
    color: '#65b32e',
    bg: '#0b2407',
    category: 'Vektor',
    defaultExePath: 'C:\\Program Files\\Corel\\CorelDRAW Graphics Suite 2024\\Programs64\\CorelDRW.exe',
    nativeProtocol: false,
    note: 'Butuh file Setup Protokol (.reg) 1× di PC desainer.',
  },
  {
    id: 'indesign',
    name: 'Adobe InDesign',
    shortCode: 'Id',
    protocol: 'indesign://',
    scheme: 'indesign',
    color: '#ff3366',
    bg: '#49021f',
    category: 'Layout',
    defaultExePath: 'C:\\Program Files\\Adobe\\Adobe InDesign 2024\\InDesign.exe',
    nativeProtocol: false,
    note: 'Butuh file Setup Protokol (.reg) 1× di PC desainer.',
  },
  {
    id: 'figma',
    name: 'Figma Desktop',
    shortCode: 'Fg',
    protocol: 'figma://',
    scheme: 'figma',
    color: '#a259ff',
    bg: '#1e1033',
    category: 'UI/Vektor',
    defaultExePath: '',
    nativeProtocol: true,
    note: 'Langsung jalan jika Figma Desktop terpasang.',
  },
  {
    id: 'canva',
    name: 'Canva Desktop',
    shortCode: 'Cv',
    protocol: 'canva://',
    scheme: 'canva',
    color: '#00c4cc',
    bg: '#042a2e',
    category: 'Layout',
    defaultExePath: '',
    nativeProtocol: true,
    note: 'Langsung jalan jika Canva Desktop terpasang.',
  },
  {
    id: 'vscode',
    name: 'VS Code',
    shortCode: 'VS',
    protocol: 'vscode://',
    scheme: 'vscode',
    color: '#38bdf8',
    bg: '#0c2333',
    category: 'Dev/SVG',
    defaultExePath: '',
    nativeProtocol: true,
    note: 'Langsung jalan jika VS Code terpasang.',
  },
  {
    id: 'inkscape_pc',
    name: 'Inkscape PC',
    shortCode: 'Ik',
    protocol: 'inkscape://',
    scheme: 'inkscape',
    color: '#e5e7eb',
    bg: '#18181b',
    category: 'Vektor',
    defaultExePath: 'C:\\Program Files\\Inkscape\\bin\\inkscape.exe',
    nativeProtocol: false,
    note: 'Open-source. Butuh Setup Protokol (.reg) 1× di PC.',
  },
];

/** Builds a Windows Registry (.reg) script so custom URL schemes launch local desktop apps cleanly. */
export function buildWindowsProtocolReg(customPaths?: Record<string, string>): string {
  const lines: string[] = [
    'Windows Registry Editor Version 5.00',
    '; in.torma Studio Desainer — Windows Protocol Launcher Setup',
    '; Klik 2x file ini di PC desainer agar ikon Photoshop/CorelDRAW/Illustrator langsung terbuka dari browser.',
    '',
  ];

  for (const app of DESKTOP_DESIGN_APPS) {
    if (app.nativeProtocol) continue;
    const rawPath = (customPaths?.[app.id] ?? app.defaultExePath).trim();
    if (!rawPath) continue;
    const escaped = rawPath.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const key = `HKEY_CURRENT_USER\\Software\\Classes\\${app.scheme}`;
    lines.push(`[${key}]`);
    lines.push(`@="URL:${app.name} Protocol"`);
    lines.push('"URL Protocol"=""');
    lines.push(`[${key}\\shell\\open\\command]`);
    lines.push(`@="\\"${escaped}\\""`);
    lines.push('');
  }

  return lines.join('\r\n');
}
