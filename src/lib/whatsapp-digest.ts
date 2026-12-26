/**
 * Automated Owner Daily Digest Builder untuk laporan ringkas ke WhatsApp pemilik.
 */
import { rupiah } from './format';

export function buildOwnerDailyDigest(input: {
  dateLabel: string;
  revenueToday: number;
  ordersIn: number;
  ordersPaid: number;
  ordersOverdue: number;
  bottleneckLabel?: string | null;
  lowStockItems?: string[];
}): string {
  const lines = [
    `*Laporan Harian in.torma — ${input.dateLabel}*`,
    `• Omzet Hari Ini: *${rupiah(input.revenueToday)}*`,
    `• Order Masuk: ${input.ordersIn} · Lunas: ${input.ordersPaid}`,
    `• Order Telat SLA: ${input.ordersOverdue}`,
    input.bottleneckLabel ? `• Bottleneck: ${input.bottleneckLabel}` : '• Bottleneck: Tidak ada (lancar)',
  ];
  if (input.lowStockItems && input.lowStockItems.length > 0) {
    lines.push(`• Stok Menipis: ${input.lowStockItems.join(', ')}`);
  }
  lines.push('', 'Panel owner: https://in-torma.vercel.app/admin/owner');
  return lines.join('\n');
}
