/**
 * Template pesan WhatsApp resmi brand `in.torma` (pure functions).
 */
import { normalizeWA, rupiah } from './format';

export type WaTemplateKey =
  | 'order_received'
  | 'payment_reminder'
  | 'design_acc'
  | 'printing_started'
  | 'ready_pickup'
  | 'completed';

export interface WaTemplateContext {
  code: string;
  customerName: string;
  serviceName: string;
  totalPrice?: number | null;
  trackUrl?: string;
  accUrl?: string;
}

export const WA_TEMPLATE_LABELS: Record<WaTemplateKey, string> = {
  order_received: 'Pesanan Diterima',
  payment_reminder: 'Pengingat Pembayaran / DP',
  design_acc: 'Konfirmasi ACC Desain',
  printing_started: 'Masuk Proses Cetak',
  ready_pickup: 'Siap Diambil / Kirim',
  completed: 'Pesanan Selesai & Ulasan',
};

export function renderWaTemplate(key: WaTemplateKey, ctx: WaTemplateContext): string {
  const name = ctx.customerName.trim() || 'Kak';
  const code = ctx.code.trim() || 'INT-...';
  const svc = ctx.serviceName.trim() || 'pesanan Anda';
  const priceText = ctx.totalPrice != null ? rupiah(ctx.totalPrice) : 'menyusul setelah pengecekan file';
  const trackLine = ctx.trackUrl ? `\nPantau status: ${ctx.trackUrl}` : '';
  const accLine = ctx.accUrl ? `\nBuka preview & ACC: ${ctx.accUrl}` : '';

  switch (key) {
    case 'order_received':
      return `Halo ${name}, terima kasih sudah memesan di *in.torma*!\n\nKode: *${code}*\nLayanan: ${svc}\nEstimasi total: ${priceText}${trackLine}`;
    case 'payment_reminder':
      return `Halo ${name}, ini pengingat ramah untuk pembayaran pesanan *${code}* (${svc}) di *in.torma*.\nTotal: ${priceText}${trackLine}`;
    case 'design_acc':
      return `Halo ${name}, preview desain untuk pesanan *${code}* (${svc}) sudah siap dicek di *in.torma*.\nMohon setujui atau kirim catatan revisi:${accLine}`;
    case 'printing_started':
      return `Halo ${name}, pesanan *${code}* (${svc}) sudah disetujui dan sekarang masuk proses cetak di *in.torma*.${trackLine}`;
    case 'ready_pickup':
      return `Halo ${name}, kabar baik! Pesanan *${code}* (${svc}) sudah *SIAP DIAMBIL* / dikirim dari studio *in.torma* Singkawang.${trackLine}`;
    case 'completed':
      return `Halo ${name}, terima kasih sudah mempercayakan pesanan *${code}* (${svc}) ke *in.torma*.\nJika berkenan, tinggalkan ulasan Anda ya!`;
  }
}

export function buildWaDirectLink(phone: string, message: string): string {
  const wa = normalizeWA(phone);
  if (!wa) return '';
  return `https://wa.me/${wa}?text=${encodeURIComponent(message)}`;
}
