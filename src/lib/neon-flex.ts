/**
 * Kalkulator Neon Flex Custom (LED strip + akrilik backing + adaptor 12V).
 */
export function estimateNeonFlex(input: {
  ledMeters: number;
  backingWidthCm: number;
  backingHeightCm: number;
  outdoor?: boolean;
}): {
  ledCost: number;
  acrylicCost: number;
  adapterWatts: number;
  adapterCost: number;
  totalPrice: number;
} {
  const m = Math.max(1, Number(input.ledMeters) || 1);
  const areaM2 = (Math.max(10, Number(input.backingWidthCm) || 30) / 100) * (Math.max(10, Number(input.backingHeightCm) || 20) / 100);
  const ledCost = Math.round(m * (input.outdoor ? 185000 : 145000));
  const acrylicCost = Math.round(areaM2 * 480000);
  const adapterWatts = Math.ceil(m * 10 * 1.25); // 25% headroom
  const adapterCost = adapterWatts > 60 ? 185000 : 95000;
  return {
    ledCost,
    acrylicCost,
    adapterWatts,
    adapterCost,
    totalPrice: ledCost + acrylicCost + adapterCost,
  };
}
