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

/**
 * Proyeksi pesanan untuk portal pelanggan (`POST /api/customer/auth`).
 *
 * Kebijakan privasi yang sudah berlaku dan diuji di repo ini:
 *  - `internal_note` TIDAK PERNAH dikirim ke pelanggan (api.integration.test.ts:196);
 *  - `admin_note` SENGAJA dikirim sebagai "Catatan Studio" (TrackPage.tsx:819);
 *  - `qc` dan `workflow` adalah catatan kerja internal studio (desainer, SPK,
 *    folder kerja, tahapan) dan tidak dipakai halaman pelanggan mana pun.
 *
 * Karena itu fungsi ini memakai allowlist eksplisit, bukan menyebar seluruh
 * dokumen Order. Penambahan field baru pada Order tidak otomatis bocor.
 * Lihat docs/INTORMA_TECH_AUDIT.md F-3.
 */
/**
 * Pesanan seperti yang boleh dilihat pelanggan: tanpa catatan kerja internal.
 * `qc` dan `workflow` wajib di `Order`, jadi keduanya dibuang lewat tipe.
 */
export type CustomerPortalOrder = Omit<Order, 'qc' | 'workflow' | 'production_tasks'>;

export function toCustomerPortalOrder(order: Order): CustomerPortalOrder {
  return {
    id: order.id,
    code: order.code,
    service_id: order.service_id,
    service_label: order.service_label,
    category: order.category,
    name: order.name,
    wa: order.wa,
    brief: order.brief,
    file_link: order.file_link,
    file_name: order.file_name,
    qty: order.qty,
    width_cm: order.width_cm,
    height_cm: order.height_cm,
    unit_label: order.unit_label,
    unit_rate: order.unit_rate,
    subtotal: order.subtotal,
    discount_amount: order.discount_amount,
    promo_code: order.promo_code,
    price: order.price,
    paid: order.paid,
    payment_status: order.payment_status,
    payment_proof_note: order.payment_proof_note,
    payment_proof_at: order.payment_proof_at,
    status: order.status,
    deadline_at: order.deadline_at,
    admin_note: order.admin_note,
    cancel_requested_at: order.cancel_requested_at,
    cancel_reason: order.cancel_reason,
    snapshot: order.snapshot,
    created_at: order.created_at,
    updated_at: order.updated_at,
    // Sengaja tidak disertakan: qc, workflow, production_tasks, internal_note.
  };
}
