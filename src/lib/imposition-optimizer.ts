/**
 * Multi-Stock Imposition Optimizer — bandingkan F4, A3+, dan Plano 65×100 untuk biaya termurah.
 */
export interface StockCandidate {
  id: string;
  label: string;
  widthCm: number;
  heightCm: number;
  sheetPrice: number;
}

export const DEFAULT_PRINT_STOCKS: readonly StockCandidate[] = [
  { id: 'f4', label: 'F4 (21×32 cm)', widthCm: 20.5, heightCm: 31.5, sheetPrice: 5500 },
  { id: 'a3plus', label: 'A3+ (32.5×48.5 cm)', widthCm: 31, heightCm: 47, sheetPrice: 12000 },
  { id: 'plano', label: 'Plano (65×100 cm)', widthCm: 63, heightCm: 98, sheetPrice: 36000 },
];

export interface ImpositionOptionResult {
  id: string;
  label: string;
  perSheet: number;
  orientation: 'normal' | 'rotated';
  sheetsNeeded: number;
  totalCost: number;
  wastePercent: number;
}

export function optimizeImposition(input: {
  itemWidthCm: number;
  itemHeightCm: number;
  qty: number;
  gapCm?: number;
}): {
  options: ImpositionOptionResult[];
  recommended: ImpositionOptionResult;
} {
  const iw = Math.max(1, Number(input.itemWidthCm) || 5);
  const ih = Math.max(1, Number(input.itemHeightCm) || 5);
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const gap = Math.max(0, Number(input.gapCm ?? 0.3));

  const options = DEFAULT_PRINT_STOCKS.map((s) => {
    const nCols = Math.max(0, Math.floor((s.widthCm + gap) / (iw + gap)));
    const nRows = Math.max(0, Math.floor((s.heightCm + gap) / (ih + gap)));
    const rCols = Math.max(0, Math.floor((s.widthCm + gap) / (ih + gap)));
    const rRows = Math.max(0, Math.floor((s.heightCm + gap) / (iw + gap)));
    const nCount = nCols * nRows;
    const rCount = rCols * rRows;
    const rotated = rCount > nCount;
    const perSheet = Math.max(1, rotated ? rCount : nCount);
    const sheetsNeeded = Math.ceil(qty / perSheet);
    const wastePercent = Number(Math.max(0, Math.min(100, (1 - (perSheet * iw * ih) / (s.widthCm * s.heightCm)) * 100)).toFixed(1));
    return {
      id: s.id,
      label: s.label,
      perSheet,
      orientation: rotated ? 'rotated' as const : 'normal' as const,
      sheetsNeeded,
      totalCost: sheetsNeeded * s.sheetPrice,
      wastePercent,
    };
  });

  const sorted = [...options].sort((a, b) => a.totalCost - b.totalCost || a.wastePercent - b.wastePercent);
  return { options, recommended: sorted[0] };
}
