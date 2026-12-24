/**
 * Estimasi zona antar kurir lokal Singkawang & Kalimantan Barat (pure).
 */
export type ShippingZoneKey =
  | 'pickup'
  | 'singkawang_pusat'
  | 'singkawang_pinggir'
  | 'sambas_bengkayang'
  | 'pontianak'
  | 'luar_kalbar';

export interface ShippingQuote {
  zone: ShippingZoneKey;
  label: string;
  baseFee: number;
  weightKg: number;
  totalFee: number;
  etaDays: string;
}

const ZONE_META: Record<ShippingZoneKey, { label: string; baseFee: number; perKg: number; etaDays: string }> = {
  pickup: { label: 'Ambil di Studio Singkawang', baseFee: 0, perKg: 0, etaDays: 'Hari yang sama' },
  singkawang_pusat: { label: 'Kurir Lokal Singkawang Tengah/Barat', baseFee: 10000, perKg: 2000, etaDays: '1 hari' },
  singkawang_pinggir: { label: 'Singkawang Timur/Utara/Selatan', baseFee: 18000, perKg: 3000, etaDays: '1 hari' },
  sambas_bengkayang: { label: 'Sambas / Bengkayang / Pemangkat', baseFee: 25000, perKg: 6000, etaDays: '1–2 hari' },
  pontianak: { label: 'Pontianak / Mempawah / Kubu Raya', baseFee: 22000, perKg: 8000, etaDays: '1–2 hari' },
  luar_kalbar: { label: 'Ekspedisi Nasional (Luar Kalbar)', baseFee: 35000, perKg: 18000, etaDays: '3–6 hari' },
};

export function estimateShippingQuote(zone: ShippingZoneKey, weightGrams: number): ShippingQuote {
  const meta = ZONE_META[zone];
  const weightKg = zone === 'pickup' ? 0 : Math.max(1, Math.ceil(Math.max(0, weightGrams) / 1000));
  return {
    zone,
    label: meta.label,
    baseFee: meta.baseFee,
    weightKg,
    totalFee: zone === 'pickup' ? 0 : meta.baseFee + Math.max(0, weightKg - 1) * meta.perKg,
    etaDays: meta.etaDays,
  };
}
