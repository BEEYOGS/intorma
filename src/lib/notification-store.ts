import { sql } from "@/lib/db";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  clampNotificationText,
  normalizeNotificationHref,
  notificationDedupeKey,
  normalizeQuietHours,
  type NotificationCategory,
  type NotificationPreferences,
  type QuietHours,
  type RecipientKind,
} from "@/lib/notification-center";

export type AppNotification = {
  id: number;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  readAt: string | null;
};

export type NotificationInput = {
  recipient: RecipientKind;
  recipientId: number;
  category: NotificationCategory;
  title: string;
  body?: string;
  href?: string;
  dedupeKey?: string | null;
};

const iso = (value: unknown): string | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
};

function toNotification(row: Record<string, unknown>): AppNotification {
  return {
    id: Number(row.id),
    category: (row.category as NotificationCategory) ?? "system",
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    href: normalizeNotificationHref(row.href),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    readAt: iso(row.read_at),
  };
}

/**
 * Cek sekali apakah tabel notifikasi sudah ada. Kode ini bisa dipasang sebelum
 * migrasi dijalankan, jadi halaman tidak boleh gagal hanya karena tabel belum ada.
 */
export async function notificationTablesReady(): Promise<boolean> {
  try {
    await sql.query("select 1 from app_notifications limit 0", []);
    return true;
  } catch {
    return false;
  }
}

export async function createNotification(input: NotificationInput): Promise<boolean> {
  if (!Number.isInteger(input.recipientId) || input.recipientId <= 0) return false;
  const title = clampNotificationText(input.title, 120);
  if (!title) return false;
  const body = clampNotificationText(input.body ?? "", 200);
  const href = normalizeNotificationHref(input.href);
  const dedupeKey = input.dedupeKey
    ? notificationDedupeKey(input.category, input.dedupeKey, "once")
    : null;
  const rows = (await sql.query(
    `insert into app_notifications (recipient_kind, recipient_id, category, title, body, href, dedupe_key)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (recipient_kind, recipient_id, dedupe_key) where dedupe_key is not null do nothing
     returning id`,
    [input.recipient, input.recipientId, input.category, title, body, href, dedupeKey],
  )) as unknown[];
  return rows.length > 0;
}

/**
 * Semua admin aktif — tujuan notifikasi operasional (pesanan & pembayaran).
 * Hanya akun aktif: admin yang dinonaktifkan tidak boleh lagi menerima data
 * pelanggan.
 */
export async function activeAdminIds(): Promise<number[]> {
  try {
    const rows = (await sql.query(
      "select id from admin_accounts where active = true order by id",
      [],
    )) as Array<{ id: number | string }>;
    return rows.map((row) => Number(row.id)).filter((id) => Number.isInteger(id) && id > 0);
  } catch {
    // Tabel admin_accounts tidak tersedia (instalasi lama): jangan gagalkan
    // alur pesanan/pembayaran hanya karena notifikasi.
    return [];
  }
}

/**
 * Catat notifikasi operasional ke kotak masuk setiap admin aktif.
 *
 * Sengaja terpisah dari `createNotification` dan TIDAK PERNAH melempar error:
 * jalur pesanan dan pembayaran harus tetap berhasil walau tabel notifikasi
 * belum termigrasi atau sedang bermasalah. Kegagalan dicatat ke log server.
 */
export async function notifyAdmins(input: {
  category: NotificationCategory;
  title: string;
  body?: string;
  href?: string;
  dedupeKey?: string | null;
}): Promise<number> {
  try {
    const admins = await activeAdminIds();
    if (!admins.length) return 0;
    let created = 0;
    for (const id of admins) {
      // dedupe memakai kunci yang sama per admin, sehingga webhook yang dikirim
      // ulang tidak menggandakan notifikasi.
      if (
        await createNotification({
          recipient: "admin",
          recipientId: id,
          category: input.category,
          title: input.title,
          body: input.body,
          href: input.href,
          dedupeKey: input.dedupeKey ?? null,
        })
      ) {
        created += 1;
      }
    }
    return created;
  } catch (error) {
    console.error("[notifyAdmins] gagal mencatat notifikasi admin", error);
    return 0;
  }
}

export async function listNotifications(
  recipient: RecipientKind,
  recipientId: number,
  limit = 50,
  options: { beforeId?: number } = {},
): Promise<AppNotification[]> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return [];
  const beforeId =
    Number.isInteger(options.beforeId) && Number(options.beforeId) > 0 ? Number(options.beforeId) : 0;
  const params = [recipient, recipientId, Math.min(100, Math.max(1, limit)), beforeId];
  const columns = "id, category, title, body, href, created_at, read_at";
  let rows: Array<Record<string, unknown>>;
  try {
    rows = (await sql.query(
      `select ${columns}
         from app_notifications
        where recipient_kind = $1 and recipient_id = $2 and archived_at is null
          and ($4::bigint = 0 or id < $4::bigint)
        order by id desc limit $3`,
      params,
    )) as Array<Record<string, unknown>>;
  } catch {
    // `archived_at` baru ada setelah migrasi 2026-12-04. Tanpa migrasi, kotak
    // masuk tetap bisa dibaca (tanpa penyaringan arsip) alih-alih error 500.
    rows = (await sql.query(
      `select ${columns}
         from app_notifications
        where recipient_kind = $1 and recipient_id = $2
          and ($4::bigint = 0 or id < $4::bigint)
        order by id desc limit $3`,
      params,
    )) as Array<Record<string, unknown>>;
  }
  return rows.map(toNotification);
}

/**
 * Urutan terbaru-dulu berarti "masih ada halaman berikutnya" bila halaman
 * penuh. Cursor-nya id notifikasi tertua pada halaman ini.
 */
export function nextNotificationCursor(items: AppNotification[], limit: number): number | null {
  if (items.length < limit || !items.length) return null;
  return items[items.length - 1].id;
}

export async function unreadNotificationCount(
  recipient: RecipientKind,
  recipientId: number,
): Promise<number> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return 0;
  let rows: Array<{ n: number | string }>;
  try {
    rows = (await sql.query(
      `select count(*)::int as n from app_notifications
        where recipient_kind = $1 and recipient_id = $2 and read_at is null and archived_at is null`,
      [recipient, recipientId],
    )) as Array<{ n: number | string }>;
  } catch {
    // Cadangan pra-migrasi: hitung yang belum dibaca tanpa kolom arsip.
    rows = (await sql.query(
      `select count(*)::int as n from app_notifications
        where recipient_kind = $1 and recipient_id = $2 and read_at is null`,
      [recipient, recipientId],
    )) as Array<{ n: number | string }>;
  }
  return Number(rows[0]?.n ?? 0);
}

/**
 * Menandai dibaca. Idopsi-nya idempoten: `read_at` hanya diisi bila masih null,
 * jadi klik ganda atau retry tidak mengubah waktu baca pertama. Pemfilteran
 * `recipient_*` di klausa where berarti pengguna tidak bisa menyentuh
 * notifikasi orang lain bahkan dengan menebak id.
 */
export async function markNotificationsRead(
  recipient: RecipientKind,
  recipientId: number,
  ids?: number[],
): Promise<number> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return 0;
  const list = (ids ?? []).filter((id) => Number.isInteger(id) && id > 0).slice(0, 200);
  if (ids && ids.length && !list.length) return 0;
  const rows = (await sql.query(
    `update app_notifications set read_at = now()
      where recipient_kind = $1 and recipient_id = $2 and read_at is null
        and ($3::bigint[] is null or id = any($3::bigint[]))
      returning id`,
    [recipient, recipientId, list.length ? list : null],
  )) as unknown[];
  return rows.length;
}

/** Arsip (hapus dari kotak masuk) hanya untuk penerima notifikasi itu sendiri. */
export async function archiveNotification(
  recipient: RecipientKind,
  recipientId: number,
  notificationId: number,
): Promise<boolean> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return false;
  if (!Number.isInteger(notificationId) || notificationId <= 0) return false;
  try {
    const rows = (await sql.query(
      `update app_notifications set archived_at = now(), read_at = coalesce(read_at, now())
        where id = $3::bigint and recipient_kind = $1 and recipient_id = $2 and archived_at is null
        returning id`,
      [recipient, recipientId, notificationId],
    )) as unknown[];
    return rows.length > 0;
  } catch {
    // Pra-migrasi: kolom arsip belum ada. Tandai dibaca saja supaya pengguna
    // tidak melihat error; item baru benar-benar hilang setelah migrasi.
    return false;
  }
}

export async function notificationPreferences(
  recipient: RecipientKind,
  recipientId: number,
): Promise<NotificationPreferences> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return DEFAULT_NOTIFICATION_PREFERENCES;
  // Kolom baru bisa belum ada bila migrasi belum diterapkan; query cadangan
  // memakai kolom lama supaya halaman tidak gagal.
  let rows: Array<Record<string, unknown>>;
  try {
    rows = (await sql.query(
      `select push_enabled, chat_push, order_push, show_message_preview, announcement_push, security_push,
              quiet_hours_enabled, quiet_start, quiet_end, quiet_offset_minutes
         from notification_preferences
        where recipient_kind = $1 and recipient_id = $2`,
      [recipient, recipientId],
    )) as Array<Record<string, unknown>>;
  } catch {
    try {
      rows = (await sql.query(
        `select push_enabled, chat_push, order_push, show_message_preview, announcement_push, security_push
           from notification_preferences
          where recipient_kind = $1 and recipient_id = $2`,
        [recipient, recipientId],
      )) as Array<Record<string, unknown>>;
    } catch {
      rows = (await sql.query(
        `select push_enabled, chat_push, order_push
           from notification_preferences
          where recipient_kind = $1 and recipient_id = $2`,
        [recipient, recipientId],
      )) as Array<Record<string, unknown>>;
    }
  }
  const row = rows[0];
  if (!row) return DEFAULT_NOTIFICATION_PREFERENCES;
  return {
    pushEnabled: row.push_enabled !== false,
    chatPush: row.chat_push !== false,
    orderPush: row.order_push !== false,
    showMessagePreview: row.show_message_preview === true,
    announcementPush: row.announcement_push !== false,
    securityPush: row.security_push !== false,
    // Jam tenang hanya berlaku bila formatnya sah; nilai rusak = tidak aktif.
    quietHours: normalizeQuietHours({
      enabled: row.quiet_hours_enabled === true,
      start: row.quiet_start,
      end: row.quiet_end,
      offsetMinutes: row.quiet_offset_minutes == null ? null : Number(row.quiet_offset_minutes),
    }),
  };
}

/** Preferensi + jam tenang penerima, dipakai pemanggil push. */
export async function quietHoursFor(
  recipient: RecipientKind,
  recipientId: number,
): Promise<QuietHours | null> {
  const prefs = await notificationPreferences(recipient, recipientId);
  return prefs.quietHours ?? null;
}

export async function saveNotificationPreferences(
  recipient: RecipientKind,
  recipientId: number,
  prefs: NotificationPreferences,
): Promise<void> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return;
  // Nilai dari klien divalidasi ulang di sini agar constraint database tidak
  // pernah dilanggar; nilai rusak jatuh ke default, bukan error 500.
  const quiet = normalizeQuietHours(prefs.quietHours);
  await sql.query(
    `insert into notification_preferences
       (recipient_kind, recipient_id, push_enabled, chat_push, order_push,
        show_message_preview, announcement_push, security_push,
        quiet_hours_enabled, quiet_start, quiet_end, quiet_offset_minutes, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
     on conflict (recipient_kind, recipient_id) do update
       set push_enabled = excluded.push_enabled,
           chat_push = excluded.chat_push,
           order_push = excluded.order_push,
           show_message_preview = excluded.show_message_preview,
           announcement_push = excluded.announcement_push,
           security_push = excluded.security_push,
           quiet_hours_enabled = excluded.quiet_hours_enabled,
           quiet_start = excluded.quiet_start,
           quiet_end = excluded.quiet_end,
           quiet_offset_minutes = excluded.quiet_offset_minutes,
           updated_at = now()`,
    [
      recipient,
      recipientId,
      prefs.pushEnabled,
      prefs.chatPush,
      prefs.orderPush,
      prefs.showMessagePreview,
      prefs.announcementPush,
      prefs.securityPush,
      quiet.enabled,
      quiet.start,
      quiet.end,
      quiet.offsetMinutes,
    ],
  );
}
