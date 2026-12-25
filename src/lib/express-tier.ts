export type ExpressTierId = 'reguler' | 'express_24h' | 'kilat_same_day';

export interface ExpressTierOption {
  id: ExpressTierId;
  label: string;
  description: string;
  surchargePercent: number;
  minSurcharge: number;
  speedMultiplier: number;
}

export const EXPRESS_TIERS: ReadonlyArray<ExpressTierOption> = [
  {
    id: 'reguler',
    label: 'Reguler',
    description: 'Antrean normal studio tanpa biaya tambahan',
    surchargePercent: 0,
    minSurcharge: 0,
    speedMultiplier: 1,
  },
  {
    id: 'express_24h',
    label: 'Express 24 Jam',
    description: 'Prioritas produksi di atas antrean reguler',
    surchargePercent: 25,
    minSurcharge: 15_000,
    speedMultiplier: 0.4,
  },
  {
    id: 'kilat_same_day',
    label: 'Kilat Hari Sama',
    description: 'Masuk mesin langsung (file wajib siap cetak)',
    surchargePercent: 50,
    minSurcharge: 30_000,
    speedMultiplier: 0.2,
  },
];

export interface ExpressQuoteResult {
  tier: ExpressTierOption;
  basePrice: number;
  surcharge: number;
  finalPrice: number;
  estimatedDays: number;
  requiresReadyFile: boolean;
}

export function calculateExpressQuote(
  basePrice: number,
  normalDays: number,
  tierId: ExpressTierId,
): ExpressQuoteResult {
  const tier = EXPRESS_TIERS.find((t) => t.id === tierId) ?? EXPRESS_TIERS[0];
  const cleanBase = Math.max(0, Math.round(basePrice || 0));
  const rawSurcharge = Math.round((cleanBase * tier.surchargePercent) / 100);
  const surcharge = tier.id === 'reguler' ? 0 : Math.max(tier.minSurcharge, rawSurcharge);
  const estimatedDays = Math.max(
    tier.id === 'kilat_same_day' ? 0 : 1,
    Math.ceil(Math.max(1, normalDays) * tier.speedMultiplier),
  );

  return {
    tier,
    basePrice: cleanBase,
    surcharge,
    finalPrice: cleanBase + surcharge,
    estimatedDays: tier.id === 'kilat_same_day' ? 1 : estimatedDays,
    requiresReadyFile: tier.id !== 'reguler',
  };
}
