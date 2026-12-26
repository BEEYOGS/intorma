/**
 * Margin Elasticity Simulator — tabel rekomendasi harga jual di berbagai target margin.
 */
import { roundPrettyPrice } from './price-tier';

export interface MarginBand {
  targetMarginPercent: number;
  sellingPrice: number;
  profit: number;
  maxPromoDiscountPercent: number;
}

export function simulateMarginBands(
  hpp: number,
  targets: number[] = [30, 40, 50, 60],
): MarginBand[] {
  const cost = Math.max(0, Math.round(Number(hpp) || 0));
  return targets.map((pct) => {
    const safePct = Math.max(5, Math.min(85, pct));
    const rawPrice = cost / (1 - safePct / 100);
    const sellingPrice = roundPrettyPrice(rawPrice, 1000);
    const profit = Math.max(0, sellingPrice - cost);
    // Ruang diskon maksimal agar margin tetap minimal 20%
    const floorPrice = cost / 0.8;
    const maxPromoDiscountPercent = sellingPrice > floorPrice
      ? Math.floor(((sellingPrice - floorPrice) / sellingPrice) * 100)
      : 0;
    return { targetMarginPercent: safePct, sellingPrice, profit, maxPromoDiscountPercent };
  });
}
