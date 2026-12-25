import { rupiah } from './format';

export interface WaOrderSummary {
  customerName: string;
  orderCode: string;
  serviceLabel: string;
  price?: number | null;
  paid?: boolean;
  bankName?: string;
  bankAccount?: string;
  bankHolder?: string;
  trackUrl?: string;
}

export function buildWaOrderConfirmation(order: WaOrderSummary): string {
  const lines = [
    `Halo Kak ${order.customerName || 'pelanggan'},`,
    '',
    `Pesanan *${order.serviceLabel}* dengan kode *${order.orderCode}* sudah kami terima dan masuk antrean studio in.torma.`,
  ];

  if (order.price != null && order.price > 0) {
    lines.push(`Total tagihan: *${rupiah(order.price)}*${order.paid ? ' (Lunas)' : ''}`);
  }

  if (!order.paid && order.bankName && order.bankAccount) {
    lines.push('');
    lines.push('Pembayaran dapat ditransfer ke:');
    lines.push(`${order.bankName} ${order.bankAccount}${order.bankHolder ? ` a.n. ${order.bankHolder}` : ''}`);
  }

  if (order.trackUrl) {
    lines.push('');
    lines.push(`Lacak progres pesanan di sini: ${order.trackUrl}`);
  }

  lines.push('');
  lines.push('Terima kasih sudah memesan di in.torma!');
  return lines.join('\n');
}

export function buildWaReadyPickup(order: WaOrderSummary): string {
  const lines = [
    `Halo Kak ${order.customerName || 'pelanggan'},`,
    '',
    `Kabar baik! Pesanan *${order.serviceLabel}* (*${order.orderCode}*) sudah *SELESAI* dan siap diambil.`,
  ];

  if (!order.paid && order.price != null && order.price > 0) {
    lines.push(`Sisa pembayaran: *${rupiah(order.price)}*`);
  } else if (order.paid) {
    lines.push('Status pembayaran: *Lunas*.');
  }

  if (order.trackUrl) {
    lines.push('');
    lines.push(`Nota & detail: ${order.trackUrl}`);
  }

  lines.push('');
  lines.push('Silakan kabari kami sebelum mengambil ya Kak. Terima kasih!');
  return lines.join('\n');
}

export function buildWaPaymentReminder(order: WaOrderSummary): string {
  const lines = [
    `Halo Kak ${order.customerName || 'pelanggan'},`,
    '',
    `Pengingat ringan untuk pesanan *${order.serviceLabel}* (*${order.orderCode}*).`,
  ];

  if (order.price != null && order.price > 0) {
    lines.push(`Nominal tagihan: *${rupiah(order.price)}*`);
  }

  if (order.bankName && order.bankAccount) {
    lines.push(`Rekening resmi: ${order.bankName} ${order.bankAccount}${order.bankHolder ? ` a.n. ${order.bankHolder}` : ''}`);
  }

  lines.push('');
  lines.push('Jika sudah transfer, silakan balas pesan ini dengan bukti transfer atau nama pengirim agar segera kami proses. Terima kasih!');
  return lines.join('\n');
}

export function buildWaQuoteFollowup(input: {
  customerName?: string;
  serviceLabel: string;
  price: number | null;
  estimatedDays?: number;
}): string {
  const lines = [
    `Halo Kak ${input.customerName || ''}`.trim() + ',',
    '',
    `Berikut ringkasan penawaran untuk *${input.serviceLabel}*:`,
  ];

  if (input.price != null && input.price > 0) {
    lines.push(`Estimasi biaya: *${rupiah(input.price)}*`);
  } else {
    lines.push('Estimasi biaya: Menyesuaikan spesifikasi & jumlah final');
  }

  if (input.estimatedDays && input.estimatedDays > 0) {
    lines.push(`Estimasi pengerjaan: ± ${input.estimatedDays} hari kerja`);
  }

  lines.push('');
  lines.push('Kalau sudah cocok, balas *LANJUT* atau kirimkan ukuran/file siap cetak agar langsung kami jadwalkan ya Kak.');
  return lines.join('\n');
}
