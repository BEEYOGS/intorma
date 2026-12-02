import { randomUUID } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import { sql } from "@/lib/db";
import { validVapidConfiguration, type BrowserPushSubscription } from "@/lib/push-validation";

type AdminPush = {
  title: string;
  body: string;
  url: "/admin" | "/admin/pembayaran";
  tag: "new-order" | "payment-received";
};

type StoredSubscription = {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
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

export async function saveAdminPushSubscription(
  subscription: BrowserPushSubscription,
  adminId: number | null,
): Promise<void> {
  await sql`
    insert into web_push_subscriptions (admin_id, endpoint, p256dh, auth)
    values (${adminId}, ${subscription.endpoint}, ${subscription.keys.p256dh}, ${subscription.keys.auth})
    on conflict (endpoint) do update set
      admin_id = excluded.admin_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      updated_at = now()
  `;
}

export async function removeAdminPushSubscription(
  endpoint: string,
  adminId: number | null,
): Promise<void> {
  await sql`
    delete from web_push_subscriptions
    where endpoint = ${endpoint} and admin_id is not distinct from ${adminId}
  `;
}

export async function sendAdminPush(notification: AdminPush): Promise<void> {
  if (!webPushConfigured()) return;

  setVapidDetails(
    process.env.VAPID_SUBJECT!.trim(),
    browserPushPublicKey(),
    process.env.VAPID_PRIVATE_KEY!.trim(),
  );
  const subscriptions = (await sql`
    select s.id, s.endpoint, s.p256dh, s.auth
    from web_push_subscriptions s
    left join admin_accounts a on a.id = s.admin_id
    where s.admin_id is null or a.active = true
  `) as StoredSubscription[];
  if (!subscriptions.length) return;

  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body,
    url: notification.url,
    tag: `${notification.tag}-${randomUUID()}`,
  });
  const outcomes = await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: 120, urgency: "high", timeout: 5_000 },
        );
      } catch (error) {
        const statusCode =
          error && typeof error === "object" && "statusCode" in error
            ? Number(error.statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await sql`delete from web_push_subscriptions where id = ${subscription.id}`;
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
      console.error("admin web push delivery failed", { statusCode: statusCode || "unknown" });
    }
  }
}
