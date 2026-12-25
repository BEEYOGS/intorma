export type CustomerSegment = 'VIP' | 'Repeat' | 'Aktif' | 'Baru' | 'Pasif';

export function classifyCustomerSegment(input: {
  orderCount: number;
  totalSpent: number;
  daysSinceLastOrder: number;
}): CustomerSegment {
  if (input.orderCount >= 8 || input.totalSpent >= 3_000_000) return 'VIP';
  if (input.daysSinceLastOrder > 90 && input.orderCount >= 1) return 'Pasif';
  if (input.orderCount >= 3) return 'Repeat';
  if (input.orderCount >= 2) return 'Aktif';
  return 'Baru';
}
