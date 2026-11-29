/**
 * Aturan promo murni, dipakai bersama oleh endpoint validasi dan pembuatan
 * pesanan. Klaim kuota tetap dilakukan di database dengan UPDATE ... RETURNING
 * supaya paralel submit tidak bisa memakai potongan terakhir dua kali.
 */
export type PromoRule = {
  code?: unknown;
  type?: unknown;
  value?: unknown;
  min_order?: unknown;
  max_discount?: unknown;
  usage_limit?: unknown;
  used_count?: unknown;
  active?: unknown;
  expires_at?: unknown;
};

function number(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function normalizePromoCode(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

/** Alasan promo tidak bisa dipakai, atau null bila masih tersedia. */
export function promoUnavailableReason(
  promo: PromoRule | null | undefined,
  amount: number,
  now = new Date(),
): string | null {
  if (!promo) return "Kode promo tidak ditemukan.";
  if (!promo.active) return "Kode promo tidak aktif.";
  if (promo.expires_at && new Date(String(promo.expires_at)) < now) {
    return "Kode promo sudah kedaluwarsa.";
  }
  if (promo.usage_limit != null && number(promo.used_count) >= number(promo.usage_limit)) {
    return "Kuota kode promo habis.";
  }
  const minimum = number(promo.min_order ?? 0);
  if (amount < minimum) {
    return `Minimal pesanan ${minimum.toLocaleString("id-ID")} untuk kode ini.`;
  }
  return null;
}

/** Diskon final dalam rupiah; selalu antara 0 dan subtotal. */
export function calculatePromoDiscount(promo: PromoRule | null | undefined, amount: number): number {
  const base = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (!promo || base === 0) return 0;

  let discount = 0;
  if (promo.type === "percent") {
    const percent = Math.min(100, Math.max(0, number(promo.value)));
    discount = Math.round((base * percent) / 100);
    if (promo.max_discount != null) {
      discount = Math.min(discount, Math.max(0, number(promo.max_discount)));
    }
  } else if (promo.type === "fixed") {
    discount = Math.round(Math.max(0, number(promo.value)));
  }
  return Math.max(0, Math.min(discount, base));
}
