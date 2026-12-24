/**
 * Kalkulator HPP (Harga Pokok Produksi) & margin keuntungan cetak (pure functions).
 */
export interface HppInput {
  materialCostPerUnit: number;
  inkAndFinishingPerUnit: number;
  laborPerUnit: number;
  overheadTotal: number;
  qty: number;
  targetMarginPercent: number;
}

export interface HppResult {
  unitHpp: number;
  totalHpp: number;
  suggestedUnitPrice: number;
  suggestedTotalPrice: number;
  unitProfit: number;
  totalProfit: number;
  effectiveMarginPercent: number;
}

export function estimateHppMargin(input: HppInput): HppResult {
  const qty = Math.max(1, Math.floor(Number(input.qty) || 1));
  const variableUnit =
    Math.max(0, Number(input.materialCostPerUnit) || 0) +
    Math.max(0, Number(input.inkAndFinishingPerUnit) || 0) +
    Math.max(0, Number(input.laborPerUnit) || 0);
  const overhead = Math.max(0, Number(input.overheadTotal) || 0);
  const totalHpp = Math.round(variableUnit * qty + overhead);
  const unitHpp = Math.round(totalHpp / qty);
  const margin = Math.max(0, Math.min(90, Number(input.targetMarginPercent) || 0));
  const suggestedUnitPrice = Math.round(unitHpp / (1 - margin / 100));
  const suggestedTotalPrice = suggestedUnitPrice * qty;
  const totalProfit = suggestedTotalPrice - totalHpp;
  const unitProfit = Math.round(totalProfit / qty);
  const effectiveMarginPercent =
    suggestedTotalPrice > 0 ? Number(((totalProfit / suggestedTotalPrice) * 100).toFixed(1)) : 0;

  return {
    unitHpp,
    totalHpp,
    suggestedUnitPrice,
    suggestedTotalPrice,
    unitProfit,
    totalProfit,
    effectiveMarginPercent,
  };
}
