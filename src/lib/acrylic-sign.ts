/**
 * Kalkulator kebutuhan bahan & estimasi harga Signage / Plakat / Neon Box Akrilik.
 */
export type AcrylicThicknessMm = 2 | 3 | 5 | 8 | 10;

const RATE_PER_M2: Record<AcrylicThicknessMm, number> = {
  2: 280000,
  3: 390000,
  5: 620000,
  8: 980000,
  10: 1250000,
};

export interface AcrylicSignInput {
  widthCm: number;
  heightCm: number;
  thicknessMm: AcrylicThicknessMm;
  doubleSided?: boolean;
  withLed?: boolean;
  withStandoffs?: boolean;
  qty?: number;
}

export interface AcrylicSignResult {
  areaM2: number;
  perimeterM: number;
  acrylicCost: number;
  ledMeters: number;
  estimatedWatts: number;
  ledCost: number;
  standoffCount: number;
  standoffCost: number;
  unitTotal: number;
  grandTotal: number;
}

export function estimateAcrylicSign(input: AcrylicSignInput): AcrylicSignResult {
  const w = Math.max(5, Number(input.widthCm) || 5);
  const h = Math.max(5, Number(input.heightCm) || 5);
  const qty = Math.max(1, Math.floor(input.qty ?? 1));
  const areaM2 = (w / 100) * (h / 100);
  const perimeterM = (2 * (w + h)) / 100;
  const sides = input.doubleSided ? 2 : 1;

  const acrylicCost = Math.round(areaM2 * RATE_PER_M2[input.thicknessMm] * sides);
  const ledMeters = input.withLed ? Number((perimeterM * 1.15).toFixed(2)) : 0;
  const estimatedWatts = input.withLed ? Math.ceil(ledMeters * 12) : 0;
  const ledCost = input.withLed ? Math.round(ledMeters * 45000 + 85000) : 0; // + adaptor 12V
  const standoffCount = input.withStandoffs ? Math.max(4, Math.ceil(perimeterM / 1.2)) : 0;
  const standoffCost = standoffCount * 15000;
  const unitTotal = acrylicCost + ledCost + standoffCost;

  return {
    areaM2: Number(areaM2.toFixed(3)),
    perimeterM: Number(perimeterM.toFixed(2)),
    acrylicCost,
    ledMeters,
    estimatedWatts,
    ledCost,
    standoffCount,
    standoffCost,
    unitTotal,
    grandTotal: unitTotal * qty,
  };
}
