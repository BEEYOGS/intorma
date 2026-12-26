/**
 * Customer segmentation engine for in.torma CRM.
 */
export type CustomerSegment = 'VIP' | 'Repeat' | 'Baru' | 'Berisiko';

export interface CustomerSegmentInput {
  ordersCount: number;
  totalSpent: number;
  daysSinceLastOrder: number;
}

export function classifyCustomerSegment(input: CustomerSegmentInput): {
  segment: CustomerSegment;
  label: string;
  actionHint: string;
} {
  const orders = Math.max(0, Math.floor(input.ordersCount || 0));
  const spent = Math.max(0, Number(input.totalSpent) || 0);
  const idleDays = Math.max(0, Math.floor(input.daysSinceLastOrder || 0));

  if (orders >= 5 || spent >= 1_500_000) {
    return {
      segment: 'VIP',
      label: 'Pelanggan VIP',
      actionHint: idleDays > 60 ? 'Kirim promo loyalitas khusus via WA.' : 'Pertahankan prioritas produksi & diskon grosir.',
    };
  }
  if (orders >= 2 && idleDays > 90) {
    return {
      segment: 'Berisiko',
      label: 'Perlu Follow-Up',
      actionHint: 'Tawarkan diskon repeat order 10% untuk aktif kembali.',
    };
  }
  if (orders >= 2) {
    return {
      segment: 'Repeat',
      label: 'Repeat Order',
      actionHint: 'Tawarkan paket bundling hemat untuk nilai order lebih tinggi.',
    };
  }
  return {
    segment: 'Baru',
    label: 'Pelanggan Baru',
    actionHint: 'Kirim panduan order ulang & link katalog via WA.',
  };
}
