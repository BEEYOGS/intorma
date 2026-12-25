import { rupiah } from './format';

export function buildOrderShareSummary(order: {
  code: string;
  serviceLabel: string;
  statusLabel: string;
  price?: number | null;
  paid?: boolean;
  trackUrl: string;
}): string {
  const lines = [
    `Ringkasan Pesanan in.torma`,
    `Kode: ${order.code}`,
    `Layanan: ${order.serviceLabel}`,
    `Status: ${order.statusLabel}`,
  ];
  if (order.price != null && order.price > 0) {
    lines.push(`Total: ${rupiah(order.price)} (${order.paid ? 'Lunas' : 'Belum lunas'})`);
  }
  lines.push(`Pantau di: ${order.trackUrl}`);
  return lines.join('\n');
}
