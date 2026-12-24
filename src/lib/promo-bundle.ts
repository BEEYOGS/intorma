/**
 * Katalog Paket Bundling UMKM & Event in.torma Singkawang.
 */
export interface PromoBundle {
  id: string;
  name: string;
  badge: string;
  description: string;
  normalPrice: number;
  bundlePrice: number;
  items: string[];
  etaDays: string;
}

export const PROMO_BUNDLES: readonly PromoBundle[] = [
  {
    id: 'umkm_starter',
    name: 'Starter Kit UMKM',
    badge: 'Terlaris',
    description: 'Cocok untuk usaha kuliner & toko baru di Singkawang yang ingin tampil profesional.',
    normalPrice: 435000,
    bundlePrice: 349000,
    items: [
      'Spanduk Toko 300×100 cm (Flexi 340g + Mata Ayam)',
      '2 Lembar Stiker Logo A3+ Kiss Cut',
      '2 Box Kartu Nama Art Carton 260g',
      '1 X-Banner 60×160 cm Lengkap Rangka',
    ],
    etaDays: '2 hari kerja',
  },
  {
    id: 'cafe_branding',
    name: 'Branding Kafe & Minuman',
    badge: 'Hemat 22%',
    description: 'Paket lengkap tampilan gerai kopi, boba, dan makanan kekinian.',
    normalPrice: 760000,
    bundlePrice: 590000,
    items: [
      '5 Lembar Stiker Cup / Kemasan A3+ Vinyl Waterproof',
      '10 Menu Meja A4 Laminasi Doff',
      '1 Roll-Up Banner 60×160 cm Albatros',
      '250 pcs Flyer Promo A5 Bolak-Balik',
    ],
    etaDays: '2–3 hari kerja',
  },
  {
    id: 'event_akbar',
    name: 'Paket Event & Seminar',
    badge: 'Komunitas',
    description: 'Untuk panitia kampus, sekolah, instansi, dan komunitas olahraga.',
    normalPrice: 1580000,
    bundlePrice: 1290000,
    items: [
      'Backdrop Panggung 400×250 cm Korcin',
      '50 Set Lanyard Printing + ID Card PVC',
      '50 Lembar Sertifikat Jasmine / Linen',
      '2 Standing Banner Roll-Up 80×200 cm',
    ],
    etaDays: '3–4 hari kerja',
  },
];

export function bundleSavings(bundle: PromoBundle): { amount: number; percent: number } {
  const amount = Math.max(0, bundle.normalPrice - bundle.bundlePrice);
  const percent = bundle.normalPrice > 0 ? Math.round((amount / bundle.normalPrice) * 100) : 0;
  return { amount, percent };
}
