/**
 * 3-Option Quote Anchoring Generator (Ekonomis / Standar / Premium).
 */
import { roundPrettyPrice } from './price-tier';

export interface TieredQuoteOption {
  tier: 'Ekonomis' | 'Standar' | 'Premium';
  media: string;
  etaLabel: string;
  price: number;
  highlight: boolean;
  perks: string[];
}

export function buildThreeTierQuote(baseAreaM2: number, qty: number): TieredQuoteOption[] {
  const area = Math.max(0.5, Number(baseAreaM2) || 1);
  const count = Math.max(1, Math.floor(qty || 1));
  const eco = roundPrettyPrice(area * 20000 * count, 1000);
  const std = roundPrettyPrice(area * 30000 * count + 4000 * count, 1000);
  const pre = roundPrettyPrice(area * 48000 * count + 12000 * count, 1000);

  return [
    {
      tier: 'Ekonomis',
      media: 'Flexi China 280g',
      etaLabel: '2–3 hari kerja',
      price: eco,
      highlight: false,
      perks: ['Cocok promo singkat', 'Cetak full color CMYK', 'Potong rapi sesuai ukuran'],
    },
    {
      tier: 'Standar',
      media: 'Flexi 340g + Mata Ayam',
      etaLabel: '1–2 hari kerja',
      price: std,
      highlight: true,
      perks: ['Paling populer untuk toko', 'Tahan hujan & panas ~12 bln', 'Gratis mata ayam simetris'],
    },
    {
      tier: 'Premium',
      media: 'Korcin 440g Tebal + Laminasi',
      etaLabel: 'Prioritas 24 jam',
      price: pre,
      highlight: false,
      perks: ['Super awet ~24 bulan', 'Warna ekstra pekat anti-pudar', 'Prioritas antrean produksi'],
    },
  ];
}
