/**
 * Evaluator Customer Lifetime Value (LTV) & segmen pelanggan sederhana.
 */
export type CustomerSegment = 'VIP' | 'Loyal' | 'Baru' | 'Pasif';

export function evaluateCustomerLtv(input: {
  orderCount: number;
  totalSpent: number;
  daysSinceLastOrder: number;
}): { avgOrderValue: number; segment: CustomerSegment } {
  const count = Math.max(0, Math.floor(input.orderCount || 0));
  const spent = Math.max(0, Math.round(input.totalSpent || 0));
  const days = Math.max(0, Math.floor(input.daysSinceLastOrder || 0));
  const avgOrderValue = count > 0 ? Math.round(spent / count) : 0;

  let segment: CustomerSegment = 'Baru';
  if (days > 90 && count > 0) segment = 'Pasif';
  else if (spent >= 5_000_000 || count >= 10) segment = 'VIP';
  else if (count >= 3) segment = 'Loyal';

  return { avgOrderValue, segment };
}
