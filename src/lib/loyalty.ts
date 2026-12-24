/**
 * Engine loyalitas pelanggan & tier diskon otomatis in.torma.
 */
export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface LoyaltyStatus {
  tier: LoyaltyTier;
  points: number;
  suggestedDiscountPercent: number;
  nextTierSpend: number | null;
}

export function evaluateCustomerLoyalty(totalSpent: number, paidOrders: number): LoyaltyStatus {
  const spent = Math.max(0, Math.round(totalSpent || 0));
  const points = Math.floor(spent / 10_000) + Math.max(0, Math.floor(paidOrders || 0)) * 5;

  if (spent >= 10_000_000) {
    return { tier: 'PLATINUM', points, suggestedDiscountPercent: 10, nextTierSpend: null };
  }
  if (spent >= 3_000_000) {
    return { tier: 'GOLD', points, suggestedDiscountPercent: 7, nextTierSpend: 10_000_000 - spent };
  }
  if (spent >= 1_000_000) {
    return { tier: 'SILVER', points, suggestedDiscountPercent: 3, nextTierSpend: 3_000_000 - spent };
  }
  return { tier: 'BRONZE', points, suggestedDiscountPercent: 0, nextTierSpend: 1_000_000 - spent };
}
