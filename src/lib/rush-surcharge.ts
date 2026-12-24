/**
 * Kalkulator biaya prioritas / kilat (SLA) untuk order studio in.torma Singkawang.
 */
export type PriorityTier = 'reguler' | 'ekspres_24h' | 'kilat_sameday' | 'vip_subuh';

export interface PriorityOption {
  id: PriorityTier;
  label: string;
  surchargePercent: number;
  minFee: number;
  slaHours: number;
  description: string;
}

export const PRIORITY_OPTIONS: readonly PriorityOption[] = [
  {
    id: 'reguler',
    label: 'Reguler (2–3 Hari Kerja)',
    surchargePercent: 0,
    minFee: 0,
    slaHours: 48,
    description: 'Antrean standar sesuai urutan pembayaran masuk.',
  },
  {
    id: 'ekspres_24h',
    label: 'Ekspres 24 Jam',
    surchargePercent: 25,
    minFee: 15000,
    slaHours: 24,
    description: 'Prioritas produksi di atas antrean reguler.',
  },
  {
    id: 'kilat_sameday',
    label: 'Kilat Same-Day',
    surchargePercent: 50,
    minFee: 30000,
    slaHours: 6,
    description: 'File siap cetak masuk sebelum 11:00 WIB selesai sore.',
  },
  {
    id: 'vip_subuh',
    label: 'VIP Lembur / Event',
    surchargePercent: 85,
    minFee: 75000,
    slaHours: 4,
    description: 'Penanganan lembur khusus event mendesak & darurat.',
  },
];

export function calculateRushSurcharge(baseSubtotal: number, tier: PriorityTier): {
  tier: PriorityOption;
  surcharge: number;
  totalWithRush: number;
} {
  const clean = Math.max(0, Math.round(Number(baseSubtotal) || 0));
  const option = PRIORITY_OPTIONS.find((o) => o.id === tier) ?? PRIORITY_OPTIONS[0];
  const rawFee = Math.round((clean * option.surchargePercent) / 100);
  const surcharge = option.id === 'reguler' ? 0 : Math.max(option.minFee, rawFee);
  return {
    tier: option,
    surcharge,
    totalWithRush: clean + surcharge,
  };
}
