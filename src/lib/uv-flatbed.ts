/**
 * Kalkulator cetak UV Flatbed (e-money, akrilik, kayu, plakat, souvenir).
 */
export function estimateUvFlatbed(input: {
  widthCm: number;
  heightCm: number;
  qty: number;
  withWhiteInk?: boolean;
  withSpotVarnish?: boolean;
}): {
  areaCm2Each: number;
  setupFee: number;
  unitPrintCost: number;
  totalCost: number;
} {
  const w = Math.max(1, Number(input.widthCm) || 1);
  const h = Math.max(1, Number(input.heightCm) || 1);
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const areaCm2Each = Number((w * h).toFixed(1));
  const baseRatePerCm2 = 65; // Rp65/cm² CMYK
  const whiteMult = input.withWhiteInk ? 1.35 : 1;
  const varnishAdd = input.withSpotVarnish ? 2500 : 0;

  const setupFee = 25000;
  const unitPrintCost = Math.max(4000, Math.round(areaCm2Each * baseRatePerCm2 * whiteMult) + varnishAdd);
  return {
    areaCm2Each,
    setupFee,
    unitPrintCost,
    totalCost: setupFee + unitPrintCost * qty,
  };
}
