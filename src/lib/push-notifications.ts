import { sendNotification, setVapidDetails } from "web-push";
import { sql } from "@/lib/db";
import { validVapidConfiguration, type BrowserPushSubscription } from "@/lib/push-validation";
import { activeAdminIds, notificationPreferences, notifyAdmins } from "@/lib/notification-store";
import {
  notificationClickTarget,
  pushPreview,
  shouldPush,
  type NotificationCategory,
  type NotificationPreferences,
  type QuietHours,
  type RecipientKind,
} from "@/lib/notification-center";

type StoredSubscription = {
  id: number | string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

export function browserPushPublicKey(): string {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
}

export function webPushConfigured(): boolean {
  const publicKey = browserPushPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject = process.env.VAPID_SUBJECT?.trim() ?? "";
  return validVapidConfiguration(publicKey, privateKey, subject);
}

/**
 * Mengirim push ke aplikasi pengguna. Endpoint yang sudah kedaluwarsa (404/410)
 * dihapus; kegagalan lain hanya dicatat tanpa membocorkan endpoint.
 */
async function deliverPush(subscriptions: StoredSubscription[], payload: PushPayload): Promise<void> {
  if (!subscriptions.length || !webPushConfigured()) return;
  setVapidDetails(
    process.env.VAPID_SUBJECT!.trim(),
    browserPushPublicKey(),
    process.env.VAPID_PRIVATE_KEY!.trim(),
  );
  const body = JSON.stringify(payload);
  const outcomes = await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          body,
          { TTL: 120, urgency: "high", timeout: 5_000 },
        );
      } catch (error) {
        const statusCode =
          error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 0;
        if (statusCode === 404 || statusCode === 410) {
          await sql.query(`delete from web_push_subscriptions where id = $1`, [subscription.id]);
          return;
        }
        throw error;
      }
    }),
  );
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") {
      const statusCode =
        outcome.reason && typeof outcome.reason === "object" && "statusCode" in outcome.reason
          ? Number(outcome.reason.statusCode)
          : 0;
      console.error("web push delivery failed", { statusCode: statusCode || "unknown" });
    }
  }
}

export async function savePushSubscription(
  subscription: BrowserPushSubscription,
  owner: { kind: RecipientKind; id: number | null },
): Promise<void> {
  const adminId = owner.kind === "admin" ? owner.id : null;
  const customerId = owner.kind === "customer" ? owner.id : null;
  await sql.query(
    `insert into web_push_subscriptions (admin_id, customer_id, endpoint, p256dh, auth, last_seen_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (endpoint) do update set
       admin_id = excluded.admin_id,
       customer_id = excluded.customer_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       last_seen_at = now(),
       updated_at = now()`
    ,
    [adminId, customerId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth],
  );
}

export async function removePushSubscription(
  endpoint: string,
  owner: { kind: RecipientKind; id: number | null },
): Promise<void> {
  await sql.query(
    `delete from web_push_subscriptions
      where endpoint = $1
        and (($2 = 'admin' and admin_id is not distinct from $3)
          or ($2 = 'customer' and customer_id is not distinct from $3))`,
    [endpoint, owner.kind, owner.id],
  );
}

export async function pushSubscriptionsFor(
  owner: { kind: RecipientKind; id: number },
): Promise<StoredSubscription[]> {
  const rows = (await sql.query(
    `select id, endpoint, p256dh, auth from web_push_subscriptions
      where ($1 = 'admin' and admin_id = $2) or ($1 = 'customer' and customer_id = $2)`,
    [owner.kind, owner.id],
  )) as StoredSubscription[];
  return rows;
}

/** Kirim push untuk satu penerima tertentu, mengikuti preferensi mereka. */
export async function pushToRecipient(input: {
  recipient: { kind: RecipientKind; id: number };
  category: NotificationCategory;
  preferences: NotificationPreferences;
  muted: boolean;
  title: string;
  /** Isi pratinjau; hanya dipakai bila pengguna mengizinkan pratinjau. */
  preview: string;
  /** Pengganti aman bila pratinjau dimatikan. */
  genericBody: string;
  url: string;
  quiet?: QuietHours | null;
}): Promise<void> {
  if (!webPushConfigured()) return;
  if (!shouldPush(input.category, input.preferences, input.muted, input.quiet)) return;
  const subscriptions = await pushSubscriptionsFor(input.recipient);
  if (!subscriptions.length) return;
  const body = pushPreview(input.preferences, { preview: input.preview, generic: input.genericBody });
  // Tag stabil per percakapan agar dua pesan beruntun tidak menumpuk di OS.
  const tag = `${input.category}-${input.url.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}`;
  await deliverPush(subscriptions, {
    title: input.title,
    body,
    url: notificationClickTarget(input.url),
    tag,
  });
}

/**
 * Catat ke kotak masuk semua admin aktif LALU kirim push sesuai preferensi
 * masing-masing (sakelar global, kategori, jam tenang), menggantikan siaran
 * `sendAdminPush` yang mengabaikan preferensi.
 *
 * Tidak pernah melempar error: dipanggil dari jalur pesanan dan pembayaran,
 * yang keberhasilannya tidak boleh bergantung pada notifikasi.
 */
export async function dispatchAdminNotification(input: {
  category: "order" | "payment";
  title: string;
  /** Isi rinci untuk pratinjau (hanya dipakai bila admin mengizinkannya). */
  preview: string;
  /** Pengganti aman bila pratinjau dimatikan. */
  genericBody: string;
  href: "/admin" | "/admin/pembayaran" | "/admin/pesanan";
  dedupeKey?: string | null;
}): Promise<void> {
  try {
    const admins = await activeAdminIds();
    if (!admins.length) return;
    await notifyAdmins({
      category: input.category,
      title: input.title,
      body: input.preview,
      href: input.href,
      dedupeKey: input.dedupeKey ?? null,
    });
    if (!webPushConfigured()) return;
    // Isolasi per admin: kegagalan satu akun (mis. query langganan error) tidak
    // boleh membuat admin sesudahnya tidak menerima push sama sekali.
    for (const id of admins) {
      try {
        const preferences = await notificationPreferences("admin", id).catch(() => null);
        if (!preferences) continue;
        await pushToRecipient({
          recipient: { kind: "admin", id },
          category: input.category,
          preferences,
          muted: false,
          title: input.title,
          preview: input.preview,
          genericBody: input.genericBody,
          url: input.href,
          quiet: preferences.quietHours ?? null,
        });
      } catch (error) {
        console.error(`[dispatchAdminNotification] push admin ${id} gagal`, error);
      }
    }
  } catch (error) {
    console.error("[dispatchAdminNotification] gagal", error);
  }
}

export async function saveAdminPushSubscription(
  subscription: BrowserPushSubscription,
  adminId: number | null,
): Promise<void> {
  await savePushSubscription(subscription, { kind: "admin", id: adminId });
}

export async function removeAdminPushSubscription(endpoint: string, adminId: number | null): Promise<void> {
  await removePushSubscription(endpoint, { kind: "admin", id: adminId });
}
