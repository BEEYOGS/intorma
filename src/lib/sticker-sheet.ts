/**
 * Kalkulator yield & layout stiker di lembar A3+ (default 32.5 × 48.5 cm, area cetak 31 × 47 cm).
 */
export interface StickerSheetInput {
  itemWidthCm: number;
  itemHeightCm: number;
  qty: number;
  gapCm?: number;
  sheetWidthCm?: number;
  sheetHeightCm?: number;
  pricePerSheet?: number;
}

export interface StickerSheetResult {
  orientation: 'normal' | 'rotated';
  cols: number;
  rows: number;
  perSheet: number;
  sheetsNeeded: number;
  totalProduced: number;
  leftoverPcs: number;
  estimatedCost: number;
  wastePercent: number;
}

export function calculateStickerSheet(input: StickerSheetInput): StickerSheetResult {
  const iw = Math.max(0.5, Number(input.itemWidthCm) || 0.5);
  const ih = Math.max(0.5, Number(input.itemHeightCm) || 0.5);
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const gap = Math.max(0, Number(input.gapCm ?? 0.3));
  const sw = Math.max(10, Number(input.sheetWidthCm ?? 31));
  const sh = Math.max(10, Number(input.sheetHeightCm ?? 47));
  const price = Math.max(0, Math.round(input.pricePerSheet ?? 15000));

  const fit = (w: number, h: number) => {
    const cols = Math.floor((sw + gap) / (w + gap));
    const rows = Math.floor((sh + gap) / (h + gap));
    return { cols: Math.max(0, cols), rows: Math.max(0, rows), count: Math.max(0, cols * rows) };
  };

  const normal = fit(iw, ih);
  const rotated = fit(ih, iw);
  const useRotated = rotated.count > normal.count;
  const best = useRotated ? rotated : normal;
  const perSheet = Math.max(1, best.count);
  const sheetsNeeded = Math.ceil(qty / perSheet);
  const totalProduced = sheetsNeeded * perSheet;
  const usedArea = best.count * iw * ih;
  const sheetArea = sw * sh;
  const wastePercent = Number(Math.max(0, Math.min(100, (1 - usedArea / sheetArea) * 100)).toFixed(1));

  return {
    orientation: useRotated ? 'rotated' : 'normal',
    cols: best.cols,
    rows: best.rows,
    perSheet: best.count,
    sheetsNeeded,
    totalProduced,
    leftoverPcs: Math.max(0, totalProduced - qty),
    estimatedCost: sheetsNeeded * price,
    wastePercent,
  };
}
