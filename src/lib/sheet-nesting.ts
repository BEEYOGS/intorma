export interface NestingResult {
  cols: number;
  rows: number;
  count: number;
  rotated: boolean;
  efficiencyPercent: number;
  wastePercent: number;
}

export function optimizeSheetNesting(
  sheetWidthMm: number,
  sheetHeightMm: number,
  itemWidthMm: number,
  itemHeightMm: number,
  gapMm: number = 2,
  marginMm: number = 5,
): NestingResult {
  const usableW = Math.max(0, sheetWidthMm - marginMm * 2);
  const usableH = Math.max(0, sheetHeightMm - marginMm * 2);
  const iw = Math.max(1, itemWidthMm);
  const ih = Math.max(1, itemHeightMm);
  const gap = Math.max(0, gapMm);

  const fit = (w: number, h: number) => {
    const cols = usableW >= w ? Math.floor((usableW + gap) / (w + gap)) : 0;
    const rows = usableH >= h ? Math.floor((usableH + gap) / (h + gap)) : 0;
    return { cols, rows, count: cols * rows };
  };

  const normal = fit(iw, ih);
  const rotated = fit(ih, iw);
  const pickRotated = rotated.count > normal.count;
  const best = pickRotated ? rotated : normal;

  const sheetArea = Math.max(1, sheetWidthMm * sheetHeightMm);
  const usedArea = best.count * iw * ih;
  const efficiencyPercent = Number(Math.min(100, (usedArea / sheetArea) * 100).toFixed(1));

  return {
    ...best,
    rotated: pickRotated,
    efficiencyPercent,
    wastePercent: Number((100 - efficiencyPercent).toFixed(1)),
  };
}
