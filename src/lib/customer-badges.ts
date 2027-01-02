/**
 * Badge pelanggan (spesifikasi internal §7.2).
 * Badge otomatis dihitung dari histori pesanan; RESELLER dan EVENT_ORGANIZER
 * sengaja belum dihitung karena butuh penanda manual dari admin (belum ada
 * penyimpanannya) — jangan menebak status mitra dari nominal belanja.
 */
import type { CustomerSummary } from './types';

export type CustomerBadgeId = 'BARU' | 'LANGGANAN' | 'VIP' | 'PERHATIAN';
export type CustomerBadgeTone = 'neutral' | 'emerald' | 'amber' | 'rose';

export interface CustomerBadge {
  id: CustomerBadgeId;
  label: string;
  tone: CustomerBadgeTone;
  /** Penjelasan aturan, dipakai sebagai tooltip agar admin tahu asal badge. */
  reason: string;
}

/** Ambang batas kebijakan internal; ubah di sini bila aturan studio berubah. */
export const LANGGANAN_MIN_ORDERS = 5;
export const VIP_MIN_SPEND = 5_000_000;
export const PERHATIAN_MIN_CANCEL = 2;
export const PERHATIAN_CANCEL_RATIO = 0.3;
export const PERHATIAN_MIN_ORDERS = 3;

export const BADGE_TONE_CLASS: Record<CustomerBadgeTone, string> = {
  neutral:
    'border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]',
  emerald:
    'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]',
  amber:
    'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]',
  rose:
    'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]',
};

export type BadgeCustomerInput = Pick<
  CustomerSummary,
  'orders' | 'spent' | 'history'
>;

/** Jumlah pesanan yang dibatalkan pelanggan/admin, dari histori yang dimuat. */
export function cancelledOrders(customer: BadgeCustomerInput): number {
  return customer.history.filter((order) => order.status === 'batal').length;
}

/**
 * Badge yang berlaku sekarang. Urutan hasil = urutan prioritas tampilan
 * (PERHATIAN lebih dulu agar kasir melihat peringatan sebelum badge lain).
 */
export function evaluateCustomerBadges(customer: BadgeCustomerInput): CustomerBadge[] {
  const orders = Math.max(0, Math.trunc(customer.orders || 0));
  const spent = Math.max(0, customer.spent || 0);
  const cancelled = cancelledOrders(customer);
  const badges: CustomerBadge[] = [];

  const cancelRatio = orders > 0 ? cancelled / orders : 0;
  if (
    cancelled >= PERHATIAN_MIN_CANCEL ||
    (orders >= PERHATIAN_MIN_ORDERS && cancelRatio >= PERHATIAN_CANCEL_RATIO)
  ) {
    badges.push({
      id: 'PERHATIAN',
      label: 'Perlu perhatian',
      tone: 'rose',
      reason: `${cancelled} dari ${orders} pesanan dibatalkan. Wajib DP dan ACC tertulis sebelum cetak.`,
    });
  }

  if (spent >= VIP_MIN_SPEND) {
    badges.push({
      id: 'VIP',
      label: 'VIP / Corporate',
      tone: 'amber',
      reason: `Total belanja lunas ≥ ${VIP_MIN_SPEND.toLocaleString('id-ID')}. Boleh fast-track SPK.`,
    });
  }

  if (orders >= LANGGANAN_MIN_ORDERS) {
    badges.push({
      id: 'LANGGANAN',
      label: 'Langganan',
      tone: 'emerald',
      reason: `Sudah ${orders} pesanan (minimal ${LANGGANAN_MIN_ORDERS}).`,
    });
  }

  if (orders <= 1) {
    badges.push({
      id: 'BARU',
      label: 'Pelanggan baru',
      tone: 'neutral',
      reason: 'Pesanan pertama — kirim pesan sambutan setelah pesanan selesai.',
    });
  }

  return badges;
}

/** Badge utama untuk tampilan sempit (mis. kartu pesanan). */
export function primaryBadge(customer: BadgeCustomerInput): CustomerBadge | null {
  return evaluateCustomerBadges(customer)[0] ?? null;
}

/** Ringkasan satu baris untuk catatan internal / tooltip. */
export function badgeSummary(badges: readonly CustomerBadge[]): string {
  return badges.length === 0
    ? 'Pelanggan tanpa badge khusus.'
    : badges.map((badge) => badge.label).join(' · ');
}
