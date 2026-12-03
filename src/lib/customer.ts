import { isValidCode, normalizeCode, normalizeWA } from './format';
import type {
  CustomerLookupKind,
  CustomerOrderMatch,
  CustomerProfile,
  Order,
} from './types';

export interface CustomerQueryParse {
  kind: CustomerLookupKind;
  code: string;
  wa: string;
  text: string;
}

const WA_SHAPE_RE = /^\+?[\d\s().-]{6,}$/;

/**
 * Membaca input bebas dari pelanggan: kode pesanan, nomor WA, atau nama.
 * Dipakai klien maupun server supaya pelacakan konsisten.
 */
export function parseCustomerQuery(raw: string): CustomerQueryParse {
  const text = String(raw ?? '').trim();
  const code = normalizeCode(text);
  const wa = normalizeWA(text);
  let kind: CustomerLookupKind = 'none';

  if (text) {
    if (/^INT-?/.test(code)) kind = 'code';
    else if (WA_SHAPE_RE.test(text) && wa) kind = 'wa';
    else if (isValidCode(code)) kind = 'code';
    else kind = 'nama';
  }

  return { kind, code, wa, text };
}

function digitsOf(value: string): string {
  return String(value ?? '').replace(/\D/g, '');
}

/** Nomor pembanding (ternormalisasi 62xxxx) untuk mencocokkan pemilik pesanan. */
export function phoneOf(value: string): string {
  return normalizeWA(value) || digitsOf(value);
}

/**
 * Bukti kepemilikan pesanan: nomor WA yang diberikan harus sama persis
 * dengan nomor pemesan. Nama atau potongan nomor tidak pernah cukup.
 */
export function isOrderOwnedBy(order: Pick<Order, 'wa'>, wa: string): boolean {
  const claimed = phoneOf(wa);
  return claimed.length >= 8 && phoneOf(order.wa) === claimed;
}

function orderTime(order: Order): number {
  const time = new Date(order.created_at).getTime();
  return Number.isFinite(time) ? time : 0;
}

/** Identitas pelanggan ringkas dari daftar pesanan + nama yang sudah tersimpan. */
export function buildCustomerProfile(
  orders: readonly Order[],
  overrides?: { wa?: string; name?: string },
): CustomerProfile | null {
  const sorted = [...orders].sort((a, b) => orderTime(a) - orderTime(b));
  const first = sorted[0] ?? null;
  const last = sorted[sorted.length - 1] ?? null;
  const wa = phoneOf(overrides?.wa ?? '') || (last ? phoneOf(last.wa) : '');
  const name =
    (overrides?.name ?? '').trim() || (last?.name ?? '').trim() || 'Pelanggan in.torma';
  if (!wa && !orders.length) return null;
  return {
    wa,
    name,
    orders: orders.length,
    first_at: first?.created_at ?? null,
    last_at: last?.created_at ?? null,
  };
}

export function toCustomerOrderMatch(order: Order): CustomerOrderMatch {
  return {
    code: order.code,
    service_label: order.service_label,
    status: order.status,
    customer_name: order.name,
    price: order.price,
    paid: order.paid,
    created_at: order.created_at,
  };
}
