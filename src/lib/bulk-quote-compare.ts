export interface BulkTierRow {
  qty: number;
  unitPrice: number;
  totalPrice: number;
  savingsPercent: number;
  isBestValue: boolean;
}

export function buildBulkTierTable(
  baseUnitPrice: number,
  tiers: number[] = [10, 25, 50, 100, 250, 500],
  discountForQty: (qty: number) => number = (qty) => {
    if (qty >= 500) return 20;
    if (qty >= 250) return 15;
    if (qty >= 100) return 10;
    if (qty >= 50) return 7;
    if (qty >= 25) return 4;
    return 0;
  },
): BulkTierRow[] {
  const cleanBase = Math.max(0, Math.round(baseUnitPrice || 0));
  if (cleanBase === 0 || tiers.length === 0) return [];

  const rows = [...new Set(tiers.filter((q) => Number.isFinite(q) && q > 0))]
    .sort((a, b) => a - b)
    .map((qty) => {
      const pct = Math.min(60, Math.max(0, discountForQty(qty)));
      const unitPrice = Math.max(1, Math.round(cleanBase * (1 - pct / 100)));
      const totalPrice = unitPrice * qty;
      const savingsPercent = cleanBase > 0 ? Number((((cleanBase - unitPrice) / cleanBase) * 100).toFixed(1)) : 0;
      return {
        qty,
        unitPrice,
        totalPrice,
        savingsPercent,
        isBestValue: false,
      };
    });

  if (rows.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].savingsPercent > rows[bestIdx].savingsPercent) bestIdx = i;
    }
    if (rows[bestIdx].savingsPercent > 0) {
      rows[bestIdx].isBestValue = true;
    }
  }
  return rows;
}
