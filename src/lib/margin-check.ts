/**
 * Evaluator kesehatan margin harga jual vs HPP.
 */
export function evaluateMarginHealth(hpp: number, sellingPrice: number): {
  profit: number;
  marginPercent: number;
  markupPercent: number;
  status: 'SEHAT' | 'TIPIS' | 'RUGI';
  recommendedMinPrice: number;
} {
  const cost = Math.max(0, Math.round(Number(hpp) || 0));
  const price = Math.max(0, Math.round(Number(sellingPrice) || 0));
  const profit = price - cost;
  const marginPercent = price > 0 ? Number(((profit / price) * 100).toFixed(1)) : 0;
  const markupPercent = cost > 0 ? Number(((profit / cost) * 100).toFixed(1)) : 0;
  const status = profit <= 0 ? 'RUGI' : marginPercent < 25 ? 'TIPIS' : 'SEHAT';
  const recommendedMinPrice = Math.ceil((cost / 0.65) / 500) * 500; // target minimal margin 35%
  return { profit, marginPercent, markupPercent, status, recommendedMinPrice };
}
