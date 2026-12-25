export type PackagingType = 'opp' | 'polymailer' | 'kardus_kecil' | 'kardus_sedang' | 'tabung_banner';

export interface PackagingSpec {
  id: PackagingType;
  label: string;
  baseCost: number;
  bubbleWrapCost: number;
  maxWeightGrams: number;
}

export const PACKAGING_SPECS: ReadonlyArray<PackagingSpec> = [
  { id: 'opp', label: 'Plastik OPP', baseCost: 500, bubbleWrapCost: 1_000, maxWeightGrams: 300 },
  { id: 'polymailer', label: 'Polymailer Anti Air', baseCost: 1_500, bubbleWrapCost: 1_500, maxWeightGrams: 1_500 },
  { id: 'kardus_kecil', label: 'Kardus Die-Cut Kecil', baseCost: 3_000, bubbleWrapCost: 2_000, maxWeightGrams: 2_000 },
  { id: 'kardus_sedang', label: 'Kardus Corrugated Sedang', baseCost: 6_500, bubbleWrapCost: 3_500, maxWeightGrams: 6_000 },
  { id: 'tabung_banner', label: 'Tabung Gulung Banner', baseCost: 8_000, bubbleWrapCost: 2_500, maxWeightGrams: 4_000 },
];

export function estimatePackagingCost(
  type: PackagingType,
  withBubbleWrap: boolean,
  quantity: number = 1,
): { unitCost: number; totalCost: number; label: string } {
  const spec = PACKAGING_SPECS.find((p) => p.id === type) ?? PACKAGING_SPECS[0];
  const qty = Math.max(1, Math.floor(quantity));
  const unitCost = spec.baseCost + (withBubbleWrap ? spec.bubbleWrapCost : 0);
  return {
    label: spec.label,
    unitCost,
    totalCost: unitCost * qty,
  };
}
