import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { requireAdminPermission } from "@/lib/auth";
import {
  removeAdminPushSubscription,
  saveAdminPushSubscription,
  webPushConfigured,
} from "@/lib/push-notifications";
import { parseBrowserPushSubscription } from "@/lib/push-validation";

export const runtime = "nodejs";

async function authorize() {
  const guard = await requireAdminPermission("orders.update");
  if ("error" in guard) return { response: NextResponse.json({ error: guard.error }, { status: 401 }) };
  if (!webPushConfigured()) {
    return {
      response: NextResponse.json({ error: "Notifikasi perangkat belum dikonfigurasi server." }, { status: 503 }),
    };
  }
  return { actor: guard.actor };
}

export async function POST(request: Request) {
  const limited = await guardRate("admin_push_subscribe", 10);
  if (limited) return limited;
  const authorization = await authorize();
  if ("response" in authorization) return authorization.response;

  const body: unknown = await request.json().catch(() => null);
  const subscription = parseBrowserPushSubscription(body);
  if (!subscription) {
    return NextResponse.json({ error: "Data langganan notifikasi tidak valid." }, { status: 400 });
  }
  await saveAdminPushSubscription(subscription, authorization.actor.id);
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const limited = await guardRate("admin_push_unsubscribe", 10);
  if (limited) return limited;
  const authorization = await authorize();
  if ("response" in authorization) return authorization.response;

  const body: unknown = await request.json().catch(() => null);
  const subscription = parseBrowserPushSubscription(body);
  if (!subscription) {
    return NextResponse.json({ error: "Data langganan notifikasi tidak valid." }, { status: 400 });
  }
  await removeAdminPushSubscription(subscription.endpoint, authorization.actor.id);
  return NextResponse.json({ ok: true });
}
