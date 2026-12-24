/**
 * Kalkulator Cutting Sticker Vinyl / Scotlite per meter lari roll.
 */
export type VinylMaterial = 'vinyl_standar' | 'oracal' | 'scotlite_reflektif' | 'sandblast';

const RATE_PER_M2: Record<VinylMaterial, number> = {
  vinyl_standar: 65000,
  oracal: 115000,
  scotlite_reflektif: 145000,
  sandblast: 125000,
};

export interface CuttingStickerResult {
  areaM2: number;
  rollMetersUsed: number;
  materialCost: number;
  maskingCost: number;
  weedingCost: number;
  totalCost: number;
}

export function estimateCuttingSticker(input: {
  widthCm: number;
  heightCm: number;
  qty: number;
  material: VinylMaterial;
  rollWidthCm?: number;
  withMasking?: boolean;
  withWeeding?: boolean;
}): CuttingStickerResult {
  const w = Math.max(2, Number(input.widthCm) || 2);
  const h = Math.max(2, Number(input.heightCm) || 2);
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const rollW = Math.max(30, Number(input.rollWidthCm ?? 60));

  const perRow = Math.max(1, Math.floor(rollW / w));
  const rows = Math.ceil(qty / perRow);
  const rollMetersUsed = Number(((rows * (h + 1)) / 100).toFixed(2));
  const areaM2 = Number(((rollW / 100) * rollMetersUsed).toFixed(3));

  const materialCost = Math.round(areaM2 * RATE_PER_M2[input.material]);
  const maskingCost = input.withMasking ? Math.round(areaM2 * 22000) : 0;
  const weedingCost = input.withWeeding ? Math.round(areaM2 * 30000) : 0;

  return {
    areaM2,
    rollMetersUsed,
    materialCost,
    maskingCost,
    weedingCost,
    totalCost: materialCost + maskingCost + weedingCost,
  };
}
