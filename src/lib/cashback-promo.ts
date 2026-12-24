/**
 * Katalog & kalkulator cashback promo musiman Singkawang.
 */
export interface SeasonalPromo {
  id: string;
  title: string;
  period: string;
  minOrder: number;
  cashbackPercent: number;
  maxCashback: number;
  note: string;
}

export const SEASONAL_PROMOS: readonly SeasonalPromo[] = [
  { id: 'cgm', title: 'Spesial Cap Go Meh Singkawang', period: 'Februari – Maret', minOrder: 300_000, cashbackPercent: 10, maxCashback: 75_000, note: 'Spanduk festival, baliho toko, & kaos panitia.' },
  { id: 'ramadan', title: 'Ramadan & Lebaran UMKM', period: 'Menjelang Idul Fitri', minOrder: 200_000, cashbackPercent: 8, maxCashback: 50_000, note: 'Stiker hampers, box kue, & kartu ucapan.' },
  { id: 'hut_ri', title: 'Semarak Kemerdekaan 17 Agustus', period: 'Juli – Agustus', minOrder: 250_000, cashbackPercent: 12, maxCashback: 60_000, note: 'Backdrop lomba, banner RT/RW, & sertifikat.' },
  { id: 'yearend', title: 'Cetak Kalender & Akhir Tahun', period: 'November – Desember', minOrder: 500_000, cashbackPercent: 15, maxCashback: 100_000, note: 'Kalender dinding/meja, agenda, & souvenir kantor.' },
];

export function computeSeasonalCashback(amount: number, promo: SeasonalPromo): number {
  const clean = Math.max(0, Math.round(Number(amount) || 0));
  if (clean < promo.minOrder) return 0;
  return Math.min(promo.maxCashback, Math.round((clean * promo.cashbackPercent) / 100));
}
