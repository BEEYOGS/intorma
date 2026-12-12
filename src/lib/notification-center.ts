/**
 * Aturan murni pusat notifikasi: kategori, tujuan tautan, frekuensi kirim,
 * privasi pratinjau, dan jam tenang. Modul ini tidak menyentuh database maupun
 * web-push supaya bisa diuji cepat dan dipakai server maupun klien.
 */

export const NOTIFICATION_CATEGORIES = [
  "chat",
  "order",
  "payment",
  "review",
  "announcement",
  "security",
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
  /** Pratinjau isi pesan di notifikasi OS. Default aman: mati (spesifikasi §9.6). */
  showMessagePreview: boolean;
  announcementPush: boolean;
  securityPush: boolean;
  /** Jam tenang; `null`/undefined berarti tidak ada jadwal tersimpan. */
  quietHours?: QuietHours | null;
};

/**
 * Default aman: pratinjau pesan MATI, sehingga layar kunci hanya menampilkan
 * "Pesan baru". Pengguna dapat mengaktifkannya sendiri. Jam tenang mati sampai
 * pengguna mengaturnya (tanpa offset, pemblokiran tidak bisa dihitung benar).
 */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: true,
  chatPush: true,
  orderPush: true,
  showMessagePreview: false,
  announcementPush: true,
  securityPush: true,
  quietHours: { enabled: false, start: "22:00", end: "07:00", offsetMinutes: null },
};

/**
 * Normalisasi preferensi dari klien. Hanya boolean yang diterima; kunci lain
 * diabaikan, dan `showMessagePreview` default MATI bila tidak dikirim, supaya
 * permintaan yang tidak lengkap tidak pernah membuka pratinjau pesan.
 */
export function normalizeNotificationPreferences(input: unknown): NotificationPreferences {
  const source = input && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
  const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
  return {
    pushEnabled: bool(source.pushEnabled, DEFAULT_NOTIFICATION_PREFERENCES.pushEnabled),
    chatPush: bool(source.chatPush, DEFAULT_NOTIFICATION_PREFERENCES.chatPush),
    orderPush: bool(source.orderPush, DEFAULT_NOTIFICATION_PREFERENCES.orderPush),
    showMessagePreview: bool(source.showMessagePreview, DEFAULT_NOTIFICATION_PREFERENCES.showMessagePreview),
    announcementPush: bool(source.announcementPush, DEFAULT_NOTIFICATION_PREFERENCES.announcementPush),
    securityPush: bool(source.securityPush, DEFAULT_NOTIFICATION_PREFERENCES.securityPush),
    // Jam tenang tidak bisa diaktifkan dengan data rusak: helper ini
    // mengembalikan jadwal tidak aktif bila offsetnya tidak valid.
    quietHours: normalizeQuietHours(source.quietHours),
  };
}

/**
 * Normalisasi jam tenang dari klien. Nilai di luar format/waktu offset sah
 * diganti default aman, sehingga constraint database tidak pernah dilanggar
 * oleh masukan pengguna dan jam tenang tidak pernah aktif dengan data rusak.
 */
export function normalizeQuietHours(input: unknown): QuietHours {
  const source =
    input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const offset = source.offsetMinutes;
  const offsetMinutes =
    typeof offset === "number" && Number.isInteger(offset) && Math.abs(offset) <= 840 ? offset : null;
  return {
    enabled: source.enabled === true,
    start: isValidClock(source.start) ? source.start : "22:00",
    end: isValidClock(source.end) ? source.end : "07:00",
    offsetMinutes,
  };
}

export type QuietHours = {
  enabled: boolean;
  /** "HH:MM" waktu lokal pengguna. */
  start: string;
  end: string;
  /** Menit offset dari UTC; null/undefined = tidak diketahui. */
  offsetMinutes: number | null;
};

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidClock(value: unknown): value is string {
  return typeof value === "string" && HHMM.test(value);
}

export function clockMinutes(value: string): number | null {
  if (!isValidClock(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * Jam tenang: dihitung di zona waktu pengguna. Jendela yang melewati tengah
 * malam (mis. 22:00–07:00) harus bekerja, jadi perbandingannya memakai dua
 * rentang, bukan `start <= now <= end`.
 */
export function inQuietHours(quiet: QuietHours | null | undefined, now: Date): boolean {
  if (!quiet?.enabled) return false;
  const start = clockMinutes(quiet.start);
  const end = clockMinutes(quiet.end);
  if (start === null || end === null || start === end) return false;
  const offset = Number.isFinite(quiet.offsetMinutes) ? Number(quiet.offsetMinutes) : null;
  if (offset === null) return false;
  const local = new Date(now.getTime() + offset * 60_000);
  const minuteOfDay = local.getUTCHours() * 60 + local.getUTCMinutes();
  return start < end
    ? minuteOfDay >= start && minuteOfDay < end
    : minuteOfDay >= start || minuteOfDay < end;
}

/**
 * Push hanya untuk kategori yang memang diinginkan penerima. Notifikasi
 * `security` sengaja tidak bisa dimatikan lewat preferensi kategori saja;
 * hanya `pushEnabled` global dan jam tenang yang berlaku, karena peringatan
 * keamanan adalah sinyal keselamatan akun.
 */
export function shouldPush(
  category: NotificationCategory,
  preferences: NotificationPreferences,
  muted: boolean,
  quiet?: QuietHours | null,
  now: Date = new Date(),
): boolean {
  if (muted) return false;
  if (!preferences.pushEnabled) return false;
  if (category === "security") return !inQuietHours(quiet, now);
  if (inQuietHours(quiet, now)) return false;
  if (category === "chat") return preferences.chatPush;
  if (category === "order" || category === "payment") return preferences.orderPush;
  if (category === "announcement") return preferences.announcementPush;
  // review & system tidak pernah memicu push.
  return false;
}

/**
 * Isi notifikasi untuk layar kunci. Bila pratinjau dimatikan, isi pesan tidak
 * pernah ikut terkirim ke layanan push maupun ke layanan sistem operasi.
 */
export function pushPreview(
  preferences: NotificationPreferences,
  detail: { preview: string; generic: string },
): string {
  if (!preferences.showMessagePreview) return detail.generic;
  return clampNotificationText(detail.preview, 120) || detail.generic;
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

/**
 * Daftar path yang boleh dibuka dari notifikasi OS. Daftar ini harus berupa
 * allowlist positif: apa pun di luar daftar jatuh ke beranda, bukan ke area
 * admin (pelanggan tidak punya akses ke sana).
 */
export const NOTIFICATION_PATH_PREFIXES = [
  "/akun/",
  "/admin",
  "/portal",
  "/lacak/",
  "/nota/",
  "/bayar/",
] as const;

export function isAllowedNotificationPath(value: unknown): boolean {
  const href = normalizeNotificationHref(value, "");
  if (!href) return false;
  return NOTIFICATION_PATH_PREFIXES.some(
    (prefix) => href === prefix || href.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`) || href === prefix.replace(/\/$/, ""),
  );
}

/** Tujuan akhir saat notifikasi diklik: hanya path internal yang dikenal. */
export function notificationClickTarget(value: unknown): string {
  return isAllowedNotificationPath(value) ? normalizeNotificationHref(value) : "/";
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

export const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  chat: "Pesan",
  order: "Pesanan",
  payment: "Pembayaran",
  review: "Ulasan",
  announcement: "Pengumuman",
  security: "Keamanan",
  system: "Sistem",
};

/** Label kategori yang aman untuk nilai tak dikenal dari database lama. */
export function categoryLabel(value: unknown): string {
  return isNotificationCategory(value) ? CATEGORY_LABEL[value] : CATEGORY_LABEL.system;
}
