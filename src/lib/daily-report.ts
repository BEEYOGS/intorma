import { rupiah } from './format';

export interface DailyReportInput {
  dateLabel: string;
  newOrders: number;
  completedOrders: number;
  paidRevenue: number;
  unpaidBalance: number;
  overdueCount: number;
}

export function buildDailyOwnerReport(input: DailyReportInput): string {
  const lines = [
    `*Laporan Harian in.torma — ${input.dateLabel}*`,
    '',
    `• Pesanan baru: *${input.newOrders}*`,
    `• Pesanan selesai: *${input.completedOrders}*`,
    `• Omzet lunas: *${rupiah(Math.max(0, input.paidRevenue))}*`,
    `• Belum lunas / piutang: *${rupiah(Math.max(0, input.unpaidBalance))}*`,
  ];
  if (input.overdueCount > 0) {
    lines.push(`• Perlu perhatian (terlambat): *${input.overdueCount} pesanan*`);
  }
  return lines.join('\n');
}
