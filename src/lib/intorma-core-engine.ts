/**
 * in.torma Core Engine v1 — Dedicated Unified Intelligence Engine
 * Integrates open-source `culori` (MIT) perceptual colorimetry (OKLCH, CIELAB,
 * CIEDE2000 Delta-E print gamut simulation) with smart print quoting,
 * material optimization, bundle recommendations, and readiness scoring.
 */
import { converter, differenceCiede2000, formatHex, parse } from 'culori';

const toOklch = converter('oklch');
const toLab = converter('lab');
const toRgb = converter('rgb');

export interface ColorGamutReport {
  inputHex: string;
  rgbLabel: string;
  oklchLabel: string;
  labLabel: string;
  cmyk: { c: number; m: number; y: number; k: number };
  cmykLabel: string;
  simulatedPrintHex: string;
  deltaE: number;
  risk: 'Aman' | 'Geser Ringan' | 'Rawan Pudar';
  advice: string;
}

function rgbToCmykApprox(r: number, g: number, b: number) {
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.999) return { c: 0, m: 0, y: 0, k: 1 };
  return {
    c: (1 - r - k) / (1 - k),
    m: (1 - g - k) / (1 - k),
    y: (1 - b - k) / (1 - k),
    k,
  };
}

/** Simulates slight paper/ink desaturation + gamut clamp typical of CMYK print presses. */
export function analyzeColorPrintGamut(rawHex: string): ColorGamutReport {
  const parsed = parse(rawHex.trim()) ?? parse('#f97316')!;
  const rgb = toRgb(parsed) ?? { mode: 'rgb', r: 0.976, g: 0.451, b: 0.086 };
  const r = Math.max(0, Math.min(1, rgb.r));
  const g = Math.max(0, Math.min(1, rgb.g));
  const b = Math.max(0, Math.min(1, rgb.b));

  const oklch = toOklch(parsed) ?? { mode: 'oklch', l: 0.7, c: 0.18, h: 45 };
  const lab = toLab(parsed) ?? { mode: 'lab', l: 65, a: 45, b: 60 };
  const cmykRaw = rgbToCmykApprox(r, g, b);
  const cmyk = {
    c: Math.round(cmykRaw.c * 100),
    m: Math.round(cmykRaw.m * 100),
    y: Math.round(cmykRaw.y * 100),
    k: Math.round(cmykRaw.k * 100),
  };

  // Clamp extreme chroma to realistic coated CMYK offset/digital gamut (~0.20 OKLCH)
  const clampedC = Math.min(oklch.c ?? 0, 0.20);
  const compressedL = 0.04 + (oklch.l ?? 0.5) * 0.93;
  const simColor = { mode: 'oklch' as const, l: compressedL, c: clampedC, h: oklch.h ?? 0 };
  const simHex = formatHex(simColor) ?? '#ea580c';
  const deltaE = Number((differenceCiede2000()(parsed, simColor) || 0).toFixed(2));

  let risk: ColorGamutReport['risk'] = 'Aman';
  let advice = 'Warna berada di dalam gamut CMYK standar; hasil cetak sangat mendekati layar.';
  if (deltaE > 8) {
    risk = 'Rawan Pudar';
    advice = 'Warna terlalu neon/jenuh untuk CMYK standar. Pertimbangkan revisi ke versi lebih kalem atau proof cetak dulu.';
  } else if (deltaE > 3.5) {
    risk = 'Geser Ringan';
    advice = 'Sedikit pergeseran kecerahan saat cetak. Disarankan cetak test strip untuk akurasi warna brand.';
  }

  return {
    inputHex: formatHex(parsed) ?? '#f97316',
    rgbLabel: `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`,
    oklchLabel: `oklch(${((oklch.l ?? 0) * 100).toFixed(1)}% ${(oklch.c ?? 0).toFixed(3)} ${Math.round(oklch.h ?? 0)}°)`,
    labLabel: `L*${(lab.l ?? 0).toFixed(1)} a*${(lab.a ?? 0).toFixed(1)} b*${(lab.b ?? 0).toFixed(1)}`,
    cmyk,
    cmykLabel: `C${cmyk.c} M${cmyk.m} Y${cmyk.y} K${cmyk.k}`,
    simulatedPrintHex: simHex,
    deltaE,
    risk,
    advice,
  };
}

export type CoreProductId =
  | 'spanduk'
  | 'x_banner'
  | 'stiker_a3'
  | 'kartu_nama'
  | 'kaos_dtf'
  | 'mug'
  | 'paper_bag'
  | 'flyer_a4';

export interface CoreProductSpec {
  id: CoreProductId;
  label: string;
  unit: string;
  pricingMode: 'area' | 'unit';
  basePrice: number;
  defaultWcm: number;
  defaultHcm: number;
  leadHoursPerBatch: number;
  wasteFactor: number;
  bundleSuggestions: string[];
}

export const CORE_PRODUCTS: readonly CoreProductSpec[] = [
  {
    id: 'spanduk',
    label: 'Spanduk Outdoor Flexi',
    unit: 'pcs',
    pricingMode: 'area',
    basePrice: 25000,
    defaultWcm: 300,
    defaultHcm: 100,
    leadHoursPerBatch: 6,
    wasteFactor: 1.08,
    bundleSuggestions: ['X-Banner 60×160', 'Tali & Mata Ayam Ekstra', 'Stiker Promo Toko'],
  },
  {
    id: 'x_banner',
    label: 'X-Banner 60×160 + Rangka',
    unit: 'set',
    pricingMode: 'unit',
    basePrice: 95000,
    defaultWcm: 60,
    defaultHcm: 160,
    leadHoursPerBatch: 6,
    wasteFactor: 1.05,
    bundleSuggestions: ['Flyer A4 Promo', 'Kartu Nama', 'Spanduk Toko'],
  },
  {
    id: 'stiker_a3',
    label: 'Stiker Vinyl A3+ Kiss-Cut',
    unit: 'lbr',
    pricingMode: 'unit',
    basePrice: 18000,
    defaultWcm: 32.5,
    defaultHcm: 48.5,
    leadHoursPerBatch: 8,
    wasteFactor: 1.1,
    bundleSuggestions: ['Paper Bag Custom', 'Label Fragile Paket', 'Kartu Thank You'],
  },
  {
    id: 'kartu_nama',
    label: 'Kartu Nama (Box 100 pcs)',
    unit: 'box',
    pricingMode: 'unit',
    basePrice: 45000,
    defaultWcm: 9,
    defaultHcm: 5.5,
    leadHoursPerBatch: 12,
    wasteFactor: 1.06,
    bundleSuggestions: ['Stiker Segel Logo', 'Amplop / Kop Surat', 'QR vCard Digital'],
  },
  {
    id: 'kaos_dtf',
    label: 'Kaos + Sablon DTF',
    unit: 'pcs',
    pricingMode: 'unit',
    basePrice: 85000,
    defaultWcm: 30,
    defaultHcm: 40,
    leadHoursPerBatch: 24,
    wasteFactor: 1.05,
    bundleSuggestions: ['Tote Bag Sablon', 'Sticker Pack Brand', 'Hang Tag Harga'],
  },
  {
    id: 'mug',
    label: 'Mug Keramik Sublimasi',
    unit: 'pcs',
    pricingMode: 'unit',
    basePrice: 35000,
    defaultWcm: 20,
    defaultHcm: 8.5,
    leadHoursPerBatch: 12,
    wasteFactor: 1.08,
    bundleSuggestions: ['Box Kemasan Mug', 'Stiker Ucapan', 'Paper Bag Mini'],
  },
  {
    id: 'paper_bag',
    label: 'Paper Bag Kraft Custom',
    unit: 'pcs',
    pricingMode: 'unit',
    basePrice: 12000,
    defaultWcm: 22,
    defaultHcm: 30,
    leadHoursPerBatch: 24,
    wasteFactor: 1.1,
    bundleSuggestions: ['Stiker Segel Logo', 'Kartu Thank You', 'Pita Satin Brand'],
  },
  {
    id: 'flyer_a4',
    label: 'Flyer / Brosur A4 Art Paper',
    unit: 'lbr',
    pricingMode: 'unit',
    basePrice: 3500,
    defaultWcm: 21,
    defaultHcm: 29.7,
    leadHoursPerBatch: 12,
    wasteFactor: 1.07,
    bundleSuggestions: ['X-Banner 60×160', 'Stiker Promo', 'Kartu Nama'],
  },
];

export interface CoreQuoteResult {
  product: CoreProductSpec;
  qty: number;
  areaPerPcsM2: number;
  totalAreaWithWasteM2: number;
  discountPercent: number;
  subtotal: number;
  rushFee: number;
  total: number;
  dp50: number;
  estHours: number;
  bundleSuggestions: string[];
  waMessage: string;
}

export function computeSmartCoreQuote(input: {
  productId: CoreProductId;
  widthCm: number;
  heightCm: number;
  qty: number;
  rush: boolean;
  customerName?: string;
}): CoreQuoteResult {
  const product = CORE_PRODUCTS.find((p) => p.id === input.productId) ?? CORE_PRODUCTS[0];
  const w = Math.max(1, Number(input.widthCm) || product.defaultWcm);
  const h = Math.max(1, Number(input.heightCm) || product.defaultHcm);
  const qty = Math.max(1, Math.round(Number(input.qty) || 1));

  const areaPerPcsM2 = Number(((w * h) / 10000).toFixed(2));
  const billableAreaM2 = Math.max(0.5, areaPerPcsM2);
  const totalAreaWithWasteM2 = Number((areaPerPcsM2 * qty * product.wasteFactor).toFixed(2));

  const rawUnitPrice =
    product.pricingMode === 'area' ? Math.round(billableAreaM2 * product.basePrice) : product.basePrice;

  let discountPercent = 0;
  if (qty >= 100) discountPercent = 15;
  else if (qty >= 50) discountPercent = 10;
  else if (qty >= 20) discountPercent = 5;

  const gross = rawUnitPrice * qty;
  const subtotal = Math.round(gross * (1 - discountPercent / 100));
  const rushFee = input.rush ? Math.round(subtotal * 0.35) : 0;
  const total = subtotal + rushFee;
  const dp50 = Math.ceil(total * 0.5);
  const estHours = input.rush
    ? Math.max(3, Math.ceil(product.leadHoursPerBatch * 0.5))
    : Math.max(6, Math.round(product.leadHoursPerBatch + Math.floor(qty / 25) * 4));

  const fmt = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;
  const greeting = input.customerName?.trim() ? `Halo Kak ${input.customerName.trim()}, ` : 'Halo Kak, ';
  const waMessage = [
    `${greeting}berikut estimasi cepat dari *in.torma Studio Singkawang*:`,
    `• Produk: ${product.label}`,
    `• Ukuran: ${w} × ${h} cm (${qty} ${product.unit})`,
    discountPercent > 0 ? `• Diskon grosir: ${discountPercent}%` : null,
    input.rush ? `• Layanan kilat (Express): +${fmt(rushFee)}` : null,
    `• Total Estimasi: *${fmt(total)}*`,
    `• Rekomendasi DP 50%: ${fmt(dp50)}`,
    `• Estimasi Selesai: ~${estHours} jam kerja`,
    `• Saran pelengkap: ${product.bundleSuggestions.slice(0, 2).join(', ')}`,
    '',
    'Pesan langsung di: https://in-torma.vercel.app/order',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  return {
    product,
    qty,
    areaPerPcsM2,
    totalAreaWithWasteM2,
    discountPercent,
    subtotal,
    rushFee,
    total,
    dp50,
    estHours,
    bundleSuggestions: product.bundleSuggestions,
    waMessage,
  };
}

export interface ReadinessInput {
  dpi: number;
  widthCm: number;
  bleedMm: number;
  safeMm: number;
  isCmyk: boolean;
  fontsOutlined: boolean;
  colorDeltaE: number;
}

export function evaluatePrintReadiness(input: ReadinessInput): {
  score: number;
  grade: 'A' | 'B' | 'C' | 'D';
  issues: string[];
} {
  let score = 100;
  const issues: string[] = [];

  const large = input.widthCm >= 50;
  const minDpi = large ? 72 : 250;
  const idealDpi = large ? 100 : 300;
  if (input.dpi < minDpi) {
    score -= 28;
    issues.push(`DPI terlalu rendah (${input.dpi}). Naikkan minimal ${idealDpi} DPI.`);
  } else if (input.dpi < idealDpi) {
    score -= 10;
    issues.push(`DPI cukup tapi idealnya ${idealDpi} DPI untuk hasil tajam maksimal.`);
  }

  if (input.bleedMm < 2) {
    score -= 18;
    issues.push('Bleed kurang dari 2 mm — risiko tepi putih saat pemotongan.');
  }
  if (input.safeMm < 3) {
    score -= 12;
    issues.push('Area aman teks terlalu mepet (< 3 mm dari garis potong).');
  }
  if (!input.isCmyk) {
    score -= 15;
    issues.push('Mode warna belum CMYK — warna bisa bergeser saat cetak.');
  }
  if (!input.fontsOutlined) {
    score -= 15;
    issues.push('Font belum Convert Curves / Outline — risiko huruf berubah di komputer produksi.');
  }
  if (input.colorDeltaE > 8) {
    score -= 12;
    issues.push(`Delta-E warna tinggi (${input.colorDeltaE}) — warna neon berisiko pudar saat dicetak.`);
  } else if (input.colorDeltaE > 3.5) {
    score -= 5;
    issues.push(`Delta-E ${input.colorDeltaE} — ada sedikit pergeseran warna CMYK.`);
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const grade: 'A' | 'B' | 'C' | 'D' =
    finalScore >= 90 ? 'A' : finalScore >= 75 ? 'B' : finalScore >= 55 ? 'C' : 'D';

  return { score: finalScore, grade, issues };
}
