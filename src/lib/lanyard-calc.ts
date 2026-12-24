/**
 * Kalkulator kebutuhan bahan batch Lanyard & ID Card (pure).
 */
export function estimateLanyardBatch(input: {
  qty: number;
  lengthCm?: number;
  includeIdCard?: boolean;
  unitPriceLanyard?: number;
  unitPriceCard?: number;
}): {
  qty: number;
  ribbonMeters: number;
  hooksNeeded: number;
  stoppersNeeded: number;
  cardsNeeded: number;
  estimatedTotal: number;
} {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const lengthCm = Math.max(40, input.lengthCm ?? 90);
  const ribbonMeters = Number(((qty * (lengthCm + 5)) / 100).toFixed(2));
  const unitLanyard = input.unitPriceLanyard ?? 12000;
  const unitCard = input.unitPriceCard ?? 6000;
  const cardsNeeded = input.includeIdCard ? qty : 0;
  return {
    qty,
    ribbonMeters,
    hooksNeeded: qty,
    stoppersNeeded: qty,
    cardsNeeded,
    estimatedTotal: qty * unitLanyard + cardsNeeded * unitCard,
  };
}
