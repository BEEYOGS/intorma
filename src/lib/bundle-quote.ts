/**
 * Generator teks penawaran harga singkat siap kirim ke WhatsApp pelanggan.
 */
import { rupiah } from './format';

export function buildWaQuoteText(input: {
  customerName: string;
  items: Array<{ name: string; qty: number; subtotal: number }>;
  validDays?: number;
}): string {
  const total = input.items.reduce((sum, i) => sum + (Number(i.subtotal) || 0), 0);
  const lines = [
    `Halo ${input.customerName || 'Kak'}, berikut estimasi penawaran dari *in.torma Singkawang*:`,
    '',
    ...input.items.map((i, idx) => `${idx + 1}. ${i.name} (${i.qty}×) — ${rupiah(i.subtotal)}`),
    '',
    `*Total Estimasi: ${rupiah(total)}*`,
    `Masa berlaku: ${input.validDays ?? 7} hari.`,
    'Pembayaran resmi: BCA 8171 7002 13 a.n. YOGI atau QRIS otomatis.',
  ];
  return lines.join('\n');
}
