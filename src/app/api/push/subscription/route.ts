import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { getCustomer } from "@/lib/customer-auth";
import { parseBrowserPushSubscription } from "@/lib/push-validation";
import { removePushSubscription, savePushSubscription, webPushConfigured } from "@/lib/push-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Langganan push untuk pelanggan yang login. Tidak ada id dari klien. */
async function authorize() {
  const customer = await getCustomer().catch(() => null);
  if (!customer) {
    return { response: NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 }) };
  }
  if (!webPushConfigured()) {
    return { response: NextResponse.json({ error: "Notifikasi perangkat belum dikonfigurasi server." }, { status: 503 }) };
  }
  return { customer };
}

export async function POST(request: Request) {
  const limited = await guardRate("customer_push_subscribe", 10);
  if (limited) return limited;
  const authorization = await authorize();
  if ("response" in authorization) return authorization.response;

  const body: unknown = await request.json().catch(() => null);
  const subscription = parseBrowserPushSubscription(body);
  if (!subscription) {
    return NextResponse.json({ error: "Data langganan notifikasi tidak valid." }, { status: 400 });
  }
  await savePushSubscription(subscription, { kind: "customer", id: authorization.customer.id });
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const limited = await guardRate("customer_push_unsubscribe", 10);
  if (limited) return limited;
  const authorization = await authorize();
  if ("response" in authorization) return authorization.response;

  const body: unknown = await request.json().catch(() => null);
  const subscription = parseBrowserPushSubscription(body);
  if (!subscription) {
    return NextResponse.json({ error: "Data langganan notifikasi tidak valid." }, { status: 400 });
  }
  await removePushSubscription(subscription.endpoint, { kind: "customer", id: authorization.customer.id });
  return NextResponse.json({ ok: true });
}
