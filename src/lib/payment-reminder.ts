import { rupiah } from './format';
import type { Order, PaymentSettings } from './types';

export type PaymentReminderOrder = Pick<Order, 'paid' | 'status' | 'payment_status' | 'price'>;

export function isPaymentReminderEligible(order: PaymentReminderOrder): boolean {
  return Boolean(
    !order.paid &&
      order.status !== 'selesai' &&
      order.status !== 'batal' &&
      order.payment_status !== 'pending_review' &&
      typeof order.price === 'number' &&
      Number.isFinite(order.price) &&
      order.price > 0,
  );
}

export interface PaymentReminderMessageInput {
  code: string;
  name: string;
  serviceLabel: string;
  amount: number;
  settings: Pick<PaymentSettings, 'enabled' | 'bankName' | 'bankAccount' | 'bankHolder' | 'note'>;
  trackUrl: string;
}

export function buildPaymentReminderMessage(input: PaymentReminderMessageInput): string {
  const lines = [
    `Halo ${input.name}, kami mengingatkan pembayaran untuk pesanan ${input.code} (${input.serviceLabel}).`,
    `Total tagihan: ${rupiah(input.amount)}.`,
  ];

  const account = input.settings.bankAccount.trim();
  if (input.settings.enabled && account) {
    const bank = input.settings.bankName.trim() || 'rekening studio';
    const holder = input.settings.bankHolder.trim();
    lines.push(`Transfer ke ${bank}: ${account}${holder ? ` a.n. ${holder}` : ''}.`);
  } else {
    lines.push('Detail metode pembayaran tersedia di halaman lacak pesanan.');
  }

  const note = input.settings.note.trim();
  if (note) lines.push(note);
  lines.push(`Lihat detail dan konfirmasi pembayaran: ${input.trackUrl}`);

  return lines.join('\n');
}
