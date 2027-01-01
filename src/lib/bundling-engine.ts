export interface BundleItem {
  serviceId: string;
  label: string;
  normalPrice: number;
}

export interface BundlePackage {
  id: string;
  name: string;
  tagline: string;
  discountPercent: number;
  items: BundleItem[];
}

export interface BundleQuote {
  id: string;
  name: string;
  normalTotal: number;
  discountAmount: number;
  bundleTotal: number;
  savingsPercent: number;
}

/**
 * Kode tema warna kartu bundling (paritas `blood/src/ui_features.blood` -> `bundle_theme_code`):
 * - 0: emerald-teal (`#0f766e`)
 * - 1: royal-blue   (`#3b5cf6` — aksen utama / populer, identik dengan StackedActionCard)
 * - 2: royal-violet (`#6d28d9`)
 * - 3: crimson-rose (`#be123c`)
 */
export type BundleThemeKey = 'emerald-teal' | 'royal-blue' | 'royal-violet' | 'crimson-rose';

export const BUNDLE_THEME_KEYS: readonly BundleThemeKey[] = [
  'emerald-teal',
  'royal-blue',
  'royal-violet',
  'crimson-rose',
];

export function resolveBundleThemeCode(index: number, isFeatured: boolean): 0 | 1 | 2 | 3 {
  if (isFeatured) return 1;
  const idx = Number.isFinite(index) && index >= 0 ? Math.trunc(index) : 0;
  return (idx % 4) as 0 | 1 | 2 | 3;
}

export function resolveBundleThemeKey(index: number, isFeatured: boolean): BundleThemeKey {
  return BUNDLE_THEME_KEYS[resolveBundleThemeCode(index, isFeatured)];
}

export const STUDIO_BUNDLES: ReadonlyArray<BundlePackage> = [
  {
    id: 'umkm-starter',
    name: 'Paket Mulai Usaha',
    tagline: 'Identitas visual siap jualan dalam 1 minggu',
    discountPercent: 12,
    items: [
      { serviceId: 'logo', label: 'Desain Logo', normalPrice: 250_000 },
      { serviceId: 'kartu-nama', label: 'Kartu Nama 1 Box', normalPrice: 65_000 },
      { serviceId: 'spanduk-flexi', label: 'Spanduk Toko 3×1 m', normalPrice: 90_000 },
    ],
  },
  {
    id: 'event-kit',
    name: 'Paket Event & Bazar',
    tagline: 'Lengkap untuk booth, panitia, dan promosi cepat',
    discountPercent: 15,
    items: [
      { serviceId: 'spanduk-flexi', label: 'Spanduk Booth 3×1 m', normalPrice: 90_000 },
      { serviceId: 'kaos-dtf', label: 'Kaos Panitia 5 pcs', normalPrice: 375_000 },
      { serviceId: 'stiker-vinyl', label: 'Stiker Label 3 lembar A3+', normalPrice: 60_000 },
    ],
  },
  {
    id: 'packaging-boost',
    name: 'Paket Branding Kemasan',
    tagline: 'Naikkan nilai jual produk makanan & skincare',
    discountPercent: 10,
    items: [
      { serviceId: 'stiker-vinyl', label: 'Stiker Vinyl 5 lembar A3+', normalPrice: 100_000 },
      { serviceId: 'kartu-nama', label: 'Thank You Card 200 pcs', normalPrice: 90_000 },
    ],
  },
];

/** Hitung diskon & total paket (paritas integer-rupiah dengan `blood/src/ui_features.blood`). */
export function calculateBundleQuote(pkg: BundlePackage): BundleQuote {
  const normalTotal = pkg.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.normalPrice)),
    0,
  );
  const pct = Math.min(50, Math.max(0, Math.trunc(pkg.discountPercent)));
  const discountAmount = Math.floor((normalTotal * pct + 50) / 100);
  const bundleTotal = Math.max(0, normalTotal - discountAmount);
  const savingsPercent =
    normalTotal > 0 ? Number(((discountAmount / normalTotal) * 100).toFixed(1)) : 0;

  return {
    id: pkg.id,
    name: pkg.name,
    normalTotal,
    discountAmount,
    bundleTotal,
    savingsPercent,
  };
}
