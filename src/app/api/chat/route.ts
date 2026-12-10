import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { guardRate } from "@/lib/api-rate-limit";
import { currentChatActor, openConversation, sendChatMessage } from "@/lib/chat-command";
import { loadMessages } from "@/lib/chat-store";
import {
  listNotifications,
  markNotificationsRead,
  unreadNotificationCount,
} from "@/lib/notification-store";

/**
 * Polling ringan untuk percakapan dan pusat notifikasi.
 * Keamanan: identitas selalu dari cookie sesi; respons no-store karena berisi
 * pesan pribadi.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };

function unauthorized() {
  return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401, headers: noStore });
}

function toId(value: unknown): number {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number < 2_147_483_647 ? number : 0;
}

export async function GET(request: Request) {
  const actor = await currentChatActor();
  if (!actor) return unauthorized();

  const url = new URL(request.url);
  const conversationId = toId(url.searchParams.get("conversation"));

  if (!conversationId) {
    const [notifications, unreadNotifications] = await Promise.all([
      listNotifications(actor.key.kind, actor.key.id, 30),
      unreadNotificationCount(actor.key.kind, actor.key.id),
    ]);
    return NextResponse.json({ notifications, unreadNotifications }, { headers: noStore });
  }

  const afterId = toId(url.searchParams.get("after"));
  const opened = await openConversation(conversationId);
  if (!opened.ok) {
    return NextResponse.json({ error: "Percakapan tidak ditemukan." }, { status: 404, headers: noStore });
  }
  const messages = await loadMessages(conversationId, actor.key, { afterId });
  return NextResponse.json(
    { messages, read: opened.read },
    { headers: noStore },
  );
}

export async function POST(request: Request) {
  const actor = await currentChatActor();
  if (!actor) return unauthorized();

  const scope = `chat:${actor.key.kind}`;
  const limited = await guardRate(scope, 60, 60_000);
  if (limited) return limited;

  const payload: unknown = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400, headers: noStore });
  }
  const body = payload as Record<string, unknown>;
  const action = String(body.action ?? "");

  if (action === "send") {
    const result = await sendChatMessage({
      conversationId: toId(body.conversationId),
      body: body.body,
      clientRequestId: body.clientRequestId,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400, headers: noStore });
    }
    // Daftar percakapan admin memuat pratinjau; segarkan tanpa menunggu render.
    if (actor.key.kind === "admin") revalidatePath("/admin/pesan");
    return NextResponse.json({ message: result.message, duplicate: result.duplicate }, { headers: noStore });
  }

  if (action === "read") {
    const unread = await markNotificationsRead(actor.key.kind, actor.key.id);
    return NextResponse.json({ ok: true, unread }, { headers: noStore });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400, headers: noStore });
}
