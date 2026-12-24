/**
 * Kalkulator imposisi lembar cetak (stiker, kartu nama, brosur, label) — pure.
 */
export interface ImpositionResult {
  cols: number;
  rows: number;
  perSheet: number;
  rotated: boolean;
  wastePercent: number;
  sheetsNeeded: number;
}

export function calculateSheetImposition(input: {
  sheetWidthCm: number;
  sheetHeightCm: number;
  itemWidthCm: number;
  itemHeightCm: number;
  gapCm?: number;
  marginCm?: number;
  qty: number;
}): ImpositionResult {
  const margin = Math.max(0, input.marginCm ?? 0.5);
  const gap = Math.max(0, input.gapCm ?? 0.2);
  const usableW = Math.max(0, input.sheetWidthCm - margin * 2);
  const usableH = Math.max(0, input.sheetHeightCm - margin * 2);
  const itemW = Math.max(0.1, input.itemWidthCm);
  const itemH = Math.max(0.1, input.itemHeightCm);
  const qty = Math.max(1, Math.floor(input.qty || 1));

  const fit = (w: number, h: number) => {
    const cols = Math.floor((usableW + gap) / (w + gap));
    const rows = Math.floor((usableH + gap) / (h + gap));
    return { cols: Math.max(0, cols), rows: Math.max(0, rows), perSheet: Math.max(0, cols * rows) };
  };

  const normal = fit(itemW, itemH);
  const turned = fit(itemH, itemW);
  const rotated = turned.perSheet > normal.perSheet;
  const best = rotated ? turned : normal;

  const sheetArea = Math.max(1, input.sheetWidthCm * input.sheetHeightCm);
  const usedArea = best.perSheet * itemW * itemH;
  const wastePercent = Number(Math.max(0, ((sheetArea - usedArea) / sheetArea) * 100).toFixed(1));
  const sheetsNeeded = best.perSheet > 0 ? Math.ceil(qty / best.perSheet) : 0;

  return {
    cols: best.cols,
    rows: best.rows,
    perSheet: best.perSheet,
    rotated,
    wastePercent,
    sheetsNeeded,
  };
}
