/**
 * Kalkulator stiker label roll / kemasan botol & pouch.
 */
export function estimateRollLabel(input: {
  labelWidthCm: number;
  labelHeightCm: number;
  qty: number;
  waterproof?: boolean;
}): {
  metersNeeded: number;
  rollsNeeded: number;
  unitPrice: number;
  totalPrice: number;
} {
  const w = Math.max(1.5, Number(input.labelWidthCm) || 5);
  const h = Math.max(1.5, Number(input.labelHeightCm) || 5);
  const qty = Math.max(100, Math.floor(input.qty || 100));
  const areaEach = w * h;
  const baseUnit = Math.max(180, Math.round(areaEach * (input.waterproof ? 18 : 11)));
  const disc = qty >= 5000 ? 0.35 : qty >= 2000 ? 0.25 : qty >= 1000 ? 0.15 : qty >= 500 ? 0.08 : 0;
  const unitPrice = Math.round(baseUnit * (1 - disc));
  const metersNeeded = Number(((qty * (h + 0.4)) / 100).toFixed(2));
  const rollsNeeded = Math.max(1, Math.ceil(qty / 1000));
  return { metersNeeded, rollsNeeded, unitPrice, totalPrice: unitPrice * qty };
}
