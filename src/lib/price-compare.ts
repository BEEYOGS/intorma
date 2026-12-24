/**
 * Perbandingan bahan cetak populer untuk rekomendasi cepat pelanggan.
 */
export interface MediaSpec {
  id: string;
  name: string;
  environment: 'Outdoor' | 'Indoor' | 'Indoor / Outdoor';
  pricePerM2: number;
  durabilityMonths: number;
  bestFor: string;
}

export const PRINT_MEDIA_SPECS: readonly MediaSpec[] = [
  { id: 'flexi_280', name: 'Flexi China 280g', environment: 'Outdoor', pricePerM2: 20000, durabilityMonths: 6, bestFor: 'Spanduk event singkat & promo bulanan' },
  { id: 'flexi_340', name: 'Flexi 340g Standar', environment: 'Outdoor', pricePerM2: 28000, durabilityMonths: 12, bestFor: 'Banner toko, warung & spanduk jalan' },
  { id: 'korcin_440', name: 'Korcin 440g Tebal', environment: 'Outdoor', pricePerM2: 45000, durabilityMonths: 24, bestFor: 'Baliho besar, backdrop & papan nama permanen' },
  { id: 'albatros', name: 'Albatros / Luster', environment: 'Indoor', pricePerM2: 75000, durabilityMonths: 36, bestFor: 'Roll-up banner, poster & display pameran' },
  { id: 'vinyl_outdoor', name: 'Vinyl Sticker Outdoor', environment: 'Indoor / Outdoor', pricePerM2: 85000, durabilityMonths: 24, bestFor: 'Branding kaca, motor, mobil & signage akrilik' },
];
