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

export function calculateBundleQuote(pkg: BundlePackage): BundleQuote {
  const normalTotal = pkg.items.reduce((sum, item) => sum + Math.max(0, Math.round(item.normalPrice)), 0);
  const pct = Math.min(50, Math.max(0, pkg.discountPercent));
  const discountAmount = Math.round((normalTotal * pct) / 100);
  const bundleTotal = Math.max(0, normalTotal - discountAmount);
  const savingsPercent = normalTotal > 0 ? Number(((discountAmount / normalTotal) * 100).toFixed(1)) : 0;

  return {
    id: pkg.id,
    name: pkg.name,
    normalTotal,
    discountAmount,
    bundleTotal,
    savingsPercent,
  };
}
