import { sql } from "@/lib/db";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  clampNotificationText,
  normalizeNotificationHref,
  notificationDedupeKey,
  type NotificationCategory,
  type NotificationPreferences,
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

export async function listNotifications(
  recipient: RecipientKind,
  recipientId: number,
  limit = 50,
): Promise<AppNotification[]> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return [];
  const rows = (await sql.query(
    `select id, category, title, body, href, created_at, read_at
       from app_notifications
      where recipient_kind = $1 and recipient_id = $2
      order by id desc limit $3`,
    [recipient, recipientId, Math.min(100, Math.max(1, limit))],
  )) as Array<Record<string, unknown>>;
  return rows.map(toNotification);
}

export async function unreadNotificationCount(
  recipient: RecipientKind,
  recipientId: number,
): Promise<number> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return 0;
  const rows = (await sql.query(
    `select count(*)::int as n from app_notifications
      where recipient_kind = $1 and recipient_id = $2 and read_at is null`,
    [recipient, recipientId],
  )) as Array<{ n: number | string }>;
  return Number(rows[0]?.n ?? 0);
}

export async function markNotificationsRead(
  recipient: RecipientKind,
  recipientId: number,
  ids?: number[],
): Promise<number> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return 0;
  const list = (ids ?? []).filter((id) => Number.isInteger(id) && id > 0).slice(0, 200);
  const rows = (await sql.query(
    `update app_notifications set read_at = now()
      where recipient_kind = $1 and recipient_id = $2 and read_at is null
        and ($3::bigint[] is null or id = any($3::bigint[]))
      returning id`,
    [recipient, recipientId, list.length ? list : null],
  )) as unknown[];
  return rows.length;
}

export async function notificationPreferences(
  recipient: RecipientKind,
  recipientId: number,
): Promise<NotificationPreferences> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return DEFAULT_NOTIFICATION_PREFERENCES;
  const rows = (await sql.query(
    `select push_enabled, chat_push, order_push from notification_preferences
      where recipient_kind = $1 and recipient_id = $2`,
    [recipient, recipientId],
  )) as Array<{ push_enabled: boolean; chat_push: boolean; order_push: boolean }>;
  const row = rows[0];
  if (!row) return DEFAULT_NOTIFICATION_PREFERENCES;
  return {
    pushEnabled: row.push_enabled !== false,
    chatPush: row.chat_push !== false,
    orderPush: row.order_push !== false,
  };
}

export async function saveNotificationPreferences(
  recipient: RecipientKind,
  recipientId: number,
  prefs: NotificationPreferences,
): Promise<void> {
  if (!Number.isInteger(recipientId) || recipientId <= 0) return;
  await sql.query(
    `insert into notification_preferences (recipient_kind, recipient_id, push_enabled, chat_push, order_push, updated_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (recipient_kind, recipient_id) do update
       set push_enabled = excluded.push_enabled,
           chat_push = excluded.chat_push,
           order_push = excluded.order_push,
           updated_at = now()`
    ,
    [recipient, recipientId, prefs.pushEnabled, prefs.chatPush, prefs.orderPush],
  );
}
