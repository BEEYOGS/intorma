/**
 * Kalkulator cetak DTF (Direct To Film) per meter lari roll (lebar efektif 58 cm).
 */
export function estimateDtfMeter(input: {
  designWidthCm: number;
  designHeightCm: number;
  qty: number;
  pricePerMeter?: number;
  withPressFee?: boolean;
}): {
  perRow: number;
  rows: number;
  metersNeeded: number;
  printCost: number;
  pressCost: number;
  totalCost: number;
} {
  const w = Math.max(2, Number(input.designWidthCm) || 2);
  const h = Math.max(2, Number(input.designHeightCm) || 2);
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const rollW = 58;
  const gap = 0.8;

  const perRow = Math.max(1, Math.floor((rollW + gap) / (w + gap)));
  const rows = Math.ceil(qty / perRow);
  const metersNeeded = Number(((rows * (h + gap)) / 100).toFixed(2));
  const rate = Math.max(0, input.pricePerMeter ?? 55000);
  const printCost = Math.round(metersNeeded * rate);
  const pressCost = input.withPressFee ? qty * 5000 : 0;

  return {
    perRow,
    rows,
    metersNeeded,
    printCost,
    pressCost,
    totalCost: printCost + pressCost,
  };
}
