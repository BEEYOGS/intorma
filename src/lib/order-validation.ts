/**
 * Validasi form pesanan dipisah dari komponen supaya bisa diuji tanpa DOM
 * dan supaya pesan galat selalu konsisten antar langkah.
 */
import { normalizeWA } from './format';
import type { Service } from './types';

export type OrderFieldId =
  | 'name'
  | 'wa'
  | 'fileLink'
  | 'deadline'
  | 'quote'
  | 'designAck';

export type OrderErrors = Partial<Record<OrderFieldId, string>>;

export interface OrderValidationInput {
  name: string;
  wa: string;
  fileLink: string;
  deadlineIso: string;
  quoteError?: string;
  service: Pick<Service, 'category' | 'price_from'>;
  designAck: boolean;
}

const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;

/** Tautan file boleh kosong, tapi kalau diisi harus URL http(s) yang masuk akal. */
export function validateFileLink(value: string): string {
  const link = value.trim();
  if (!link) return '';
  if (!URL_RE.test(link)) return 'Tautan file harus diawali http:// atau https://.';
  return '';
}

export function validateDeadline(iso: string, now: Date = new Date()): string {
  if (!iso) return 'Tentukan jadwal target selesai.';
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return 'Jadwal target selesai tidak valid.';
  if (when.getTime() < now.getTime() - 60_000) return 'Jadwal target sudah lewat, pilih tanggal berikutnya.';
  return '';
}

export function validateOrder(input: OrderValidationInput, now: Date = new Date()): OrderErrors {
  const errors: OrderErrors = {};

  if (input.name.trim().length < 2) {
    errors.name = 'Isi nama lengkap atau nama usaha (minimal 2 karakter).';
  }
  if (!normalizeWA(input.wa)) {
    errors.wa = 'Nomor WhatsApp tidak valid, contoh: 081234567890.';
  }
  const linkError = validateFileLink(input.fileLink);
  if (linkError) errors.fileLink = linkError;

  const deadlineError = validateDeadline(input.deadlineIso, now);
  if (deadlineError) errors.deadline = deadlineError;

  if (input.service.price_from > 0 && input.quoteError) {
    errors.quote = input.quoteError;
  }
  if (input.service.category === 'design' && !input.designAck) {
    errors.designAck = 'Centang konfirmasi cakupan paket desain sebelum mengirim.';
  }

  return errors;
}

export function hasOrderErrors(errors: OrderErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Urutan field untuk memindahkan fokus ke galat pertama. */
export const ORDER_FIELD_ORDER: OrderFieldId[] = [
  'name',
  'wa',
  'fileLink',
  'deadline',
  'quote',
  'designAck',
];

export function firstErrorField(errors: OrderErrors): OrderFieldId | null {
  return ORDER_FIELD_ORDER.find((id) => Boolean(errors[id])) ?? null;
}

/** Elemen fokus untuk setiap galat: id input atau nama grup pilihan. */
export const ORDER_ERROR_TARGET: Record<OrderFieldId, string> = {
  name: 'order-name',
  wa: 'order-wa',
  fileLink: 'order-file-link',
  deadline: 'order-deadline',
  quote: 'order-spec',
  designAck: 'order-design-ack',
};

export function errorSummary(errors: OrderErrors): string {
  const first = firstErrorField(errors);
  return first ? errors[first] ?? '' : '';
}
