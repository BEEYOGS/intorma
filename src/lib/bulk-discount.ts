/**
 * Tangga diskon grosir otomatis berdasarkan kuantitas pemesanan.
 */
export interface BulkTier {
  minQty: number;
  discountPercent: number;
}

export const DEFAULT_BULK_TIERS: readonly BulkTier[] = [
  { minQty: 100, discountPercent: 20 },
  { minQty: 50, discountPercent: 15 },
  { minQty: 20, discountPercent: 10 },
  { minQty: 10, discountPercent: 5 },
];

export function applyBulkDiscount(
  unitPrice: number,
  qty: number,
  tiers: readonly BulkTier[] = DEFAULT_BULK_TIERS,
): { discountPercent: number; discountedUnitPrice: number; total: number; savings: number } {
  const cleanQty = Math.max(1, Math.floor(qty || 1));
  const cleanPrice = Math.max(0, Math.round(unitPrice || 0));
  const sorted = [...tiers].sort((a, b) => b.minQty - a.minQty);
  const matched = sorted.find((t) => cleanQty >= t.minQty);
  const discountPercent = matched?.discountPercent ?? 0;
  const discountedUnitPrice = Math.round(cleanPrice * (1 - discountPercent / 100));
  const original = cleanPrice * cleanQty;
  const total = discountedUnitPrice * cleanQty;
  return { discountPercent, discountedUnitPrice, total, savings: Math.max(0, original - total) };
}
