/**
 * Tiered wholesale bulk discount engine for in.torma printing studio.
 */
export interface BulkDiscountTier {
  minQty: number;
  discountPercent: number;
  label: string;
}

export const BULK_DISCOUNT_TIERS: readonly BulkDiscountTier[] = [
  { minQty: 1, discountPercent: 0, label: 'Satuan' },
  { minQty: 10, discountPercent: 5, label: 'Grosir Mini' },
  { minQty: 25, discountPercent: 8, label: 'UMKM / Event' },
  { minQty: 50, discountPercent: 12, label: 'Korporat' },
  { minQty: 100, discountPercent: 18, label: 'Reseller' },
];

export function computeBulkDiscount(unitPrice: number, qty: number) {
  const safePrice = Math.max(0, Number(unitPrice) || 0);
  const safeQty = Math.max(1, Math.floor(qty || 1));
  const tier =
    [...BULK_DISCOUNT_TIERS].reverse().find((t) => safeQty >= t.minQty) ?? BULK_DISCOUNT_TIERS[0];
  const gross = Math.round(safePrice * safeQty);
  const discountAmount = Math.round((gross * tier.discountPercent) / 100);
  const net = gross - discountAmount;
  return {
    tierLabel: tier.label,
    discountPercent: tier.discountPercent,
    gross,
    discountAmount,
    net,
    effectiveUnitPrice: Math.round(net / safeQty),
  };
}
