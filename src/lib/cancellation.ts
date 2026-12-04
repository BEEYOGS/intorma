import type { Order } from './types';

export const CANCEL_REASON_MIN = 8;
export const CANCEL_REASON_MAX = 500;

export function normalizeCancelReason(value: unknown): string {
  return String(value ?? '').trim().slice(0, CANCEL_REASON_MAX);
}

/** Alasan harus cukup jelas agar admin bisa menindaklanjuti tanpa bolak-balik chat. */
export function cancelReasonError(reason: string): string | null {
  if (reason.length < CANCEL_REASON_MIN) {
    return `Ceritakan alasan pembatalan minimal ${CANCEL_REASON_MIN} karakter.`;
  }
  return null;
}

/** Null berarti permintaan boleh diajukan; string berisi alasan penolakan. */
export function cancelRequestBlocker(
  order: Pick<Order, 'status' | 'cancel_requested_at'>,
): string | null {
  if (order.status === 'selesai') return 'Pesanan yang sudah selesai tidak dapat dibatalkan.';
  if (order.status === 'batal') return 'Pesanan ini sudah dibatalkan.';
  if (order.cancel_requested_at) {
    return 'Permintaan pembatalan sedang menunggu tinjauan admin.';
  }
  return null;
}
