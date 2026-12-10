/**
 * Aturan murni pusat notifikasi: kategori, tujuan tautan, dan frekuensi kirim.
 * Modul ini tidak menyentuh database maupun web-push supaya bisa diuji cepat.
 */

export const NOTIFICATION_CATEGORIES = [
  "chat",
  "order",
  "payment",
  "review",
  "system",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
export type RecipientKind = "customer" | "admin";

export function isNotificationCategory(value: unknown): value is NotificationCategory {
  return (NOTIFICATION_CATEGORIES as readonly string[]).includes(String(value));
}

export type NotificationPreferences = {
  pushEnabled: boolean;
  chatPush: boolean;
  orderPush: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: true,
  chatPush: true,
  orderPush: true,
};

/** Push hanya untuk kategori yang memang diinginkan penerima. */
export function shouldPush(
  category: NotificationCategory,
  preferences: NotificationPreferences,
  muted: boolean,
): boolean {
  if (muted) return false;
  if (!preferences.pushEnabled) return false;
  if (category === "chat") return preferences.chatPush;
  if (category === "order" || category === "payment") return preferences.orderPush;
  // review & system tidak pernah memicu push.
  return false;
}

/**
 * Hanya path internal yang boleh dipakai sebagai tujuan notifikasi. URL absolut
 * atau `//host` ditolak supaya push tidak bisa menjadi open redirect.
 */
export function normalizeNotificationHref(value: unknown, fallback = "/"): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return fallback;
  if (!text.startsWith("/")) return fallback;
  if (text.startsWith("//") || text.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(text)) return fallback;
  return text.length > 512 ? fallback : text;
}

export function clampNotificationText(value: unknown, max: number): string {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
}

/**
 * Kunci dedupe untuk menahan notifikasi ganda ketika webhook atau cron diulang.
 * Selalu memuat entity + peristiwa; null berarti notifikasi tanpa dedupe.
 */
export function notificationDedupeKey(
  category: NotificationCategory,
  entity: string,
  event: string,
): string | null {
  const clean = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9:_-]/g, "").slice(0, 80);
  const safeCategory = isNotificationCategory(category) ? category : "system";
  const safeEntity = clean(entity);
  const safeEvent = clean(event);
  if (!safeEntity || !safeEvent) return null;
  return `${safeCategory}:${safeEntity}:${safeEvent}`;
}

export function unreadBadge(count: number, max = 99): string {
  const value = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  if (value <= 0) return "";
  return value > max ? `${max}+` : String(value);
}

/** Jumlah unread untuk pembaca layar; nol tidak membacakan apa pun. */
export function unreadAnnouncement(count: number, noun = "notifikasi"): string {
  const value = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  if (value === 0) return "";
  return `${value} ${noun} belum dibaca`;
}
