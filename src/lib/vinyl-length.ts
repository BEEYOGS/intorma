/**
 * Estimasi panjang gulungan vinyl / DTF meteran untuk produksi cutting.
 */
export function estimateRollLengthCm(input: {
  rollWidthCm: number;
  itemWidthCm: number;
  itemHeightCm: number;
  qty: number;
  gapCm?: number;
}): { perRow: number; rows: number; lengthCm: number; lengthMeters: number } {
  const rollW = Math.max(1, input.rollWidthCm);
  const gap = Math.max(0, input.gapCm ?? 0.5);
  const itemW = Math.max(0.5, input.itemWidthCm);
  const itemH = Math.max(0.5, input.itemHeightCm);
  const qty = Math.max(1, Math.floor(input.qty || 1));

  const perRow = Math.max(1, Math.floor((rollW + gap) / (itemW + gap)));
  const rows = Math.ceil(qty / perRow);
  const lengthCm = Number((rows * itemH + Math.max(0, rows - 1) * gap).toFixed(1));
  return { perRow, rows, lengthCm, lengthMeters: Number((lengthCm / 100).toFixed(2)) };
}
