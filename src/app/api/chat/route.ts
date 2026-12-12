import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  chatRateLimited,
  chatTyping,
  currentChatActor,
  openConversation,
  sendChatMessage,
  type ChatActor,
} from "@/lib/chat-command";
import { loadMessagePage, partnerPresence } from "@/lib/chat-store";
import {
  listNotifications,
  markNotificationsRead,
  unreadNotificationCount,
} from "@/lib/notification-store";
import { MESSAGE_PAGE_SIZE, parseMessageCursor } from "@/lib/chat";
import type { ChatRateAction } from "@/lib/chat-shared";

/**
 * Polling ringan untuk percakapan dan pusat notifikasi.
 * Keamanan: identitas selalu dari cookie sesi; respons no-store karena berisi
 * pesan pribadi.
 *
 * GET tidak menulis apa pun ke database (kecuali `mark=1` yang eksplisit),
 * supaya polling tiap beberapa detik tidak menjadi beban tulis di Neon.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };

function unauthorized() {
  return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401, headers: noStore });
}

function notFound() {
  // Pesan dan kode yang sama untuk percakapan yang tidak ada dan yang bukan
  // milik pelaku, agar keberadaan percakapan orang lain tidak bisa ditebak.
  return NextResponse.json({ error: "Percakapan tidak ditemukan." }, { status: 404, headers: noStore });
}

function throttled() {
  return NextResponse.json(
    { error: "Terlalu banyak permintaan. Tunggu sebentar." },
    { status: 429, headers: { ...noStore, "Retry-After": "10" } },
  );
}

function badRequest(message = "Permintaan tidak valid.") {
  return NextResponse.json({ error: message }, { status: 400, headers: noStore });
}

function toId(value: unknown): number {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number < 2_147_483_647 ? number : 0;
}

/** GET tidak boleh diblokir kuota kirim; kuota GET lebih longgar (4 s/tab). */
async function guard(action: ChatRateAction, actor: ChatActor): Promise<boolean> {
  return chatRateLimited(action, actor.key);
}

export async function GET(request: Request) {
  const actor = await currentChatActor();
  if (!actor) return unauthorized();

  const url = new URL(request.url);
  const conversationId = toId(url.searchParams.get("conversation"));

  if (!conversationId) {
    if (await guard("read", actor)) return throttled();
    const [notifications, unreadNotifications] = await Promise.all([
      listNotifications(actor.key.kind, actor.key.id, 30),
      unreadNotificationCount(actor.key.kind, actor.key.id),
    ]);
    return NextResponse.json({ notifications, unreadNotifications }, { headers: noStore });
  }

  if (await guard("poll", actor)) return throttled();

  const cursor = parseMessageCursor({
    before: url.searchParams.get("before"),
    after: url.searchParams.get("after"),
  });
  const limitParam = toId(url.searchParams.get("limit"));

  // Penandaan dibaca hanya saat diminta eksplisit (membuka utas / tab kembali
  // terlihat), bukan di setiap polling.
  let read = 0;
  if (url.searchParams.get("mark") === "1") {
    const opened = await openConversation(conversationId, actor);
    if (!opened.ok) return notFound();
    read = opened.read;
  }

  const [page, presence] = await Promise.all([
    loadMessagePage(conversationId, actor.key, {
      afterId: cursor?.direction === "newer" ? cursor.id : undefined,
      beforeId: cursor?.direction === "older" ? cursor.id : undefined,
      limit: limitParam || MESSAGE_PAGE_SIZE,
    }),
    partnerPresence(conversationId, actor.key),
  ]);

  // Non-anggota selalu mendapat halaman kosong dan presence null dari store
  // (keanggotaan ada di klausa where). Bedakan dari percakapan kosong yang sah.
  if (!presence && cursor === null && url.searchParams.get("mark") !== "1") {
    return notFound();
  }

  return NextResponse.json(
    {
      messages: page.messages,
      hasMore: page.hasMore,
      nextCursor: page.nextCursor,
      read,
      presence: presence
        ? { name: presence.name, online: presence.online, typing: presence.typing }
        : null,
    },
    { headers: noStore },
  );
}

export async function POST(request: Request) {
  const actor = await currentChatActor();
  if (!actor) return unauthorized();

  const payload: unknown = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return badRequest();
  }
  const body = payload as Record<string, unknown>;
  const action = String(body.action ?? "");

  if (action === "send") {
    if (await guard("send", actor)) return throttled();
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
    if (await guard("read", actor)) return throttled();
    // Dua mode sengaja dipisah:
    //  - dengan conversationId: tandai pesan percakapan itu dibaca saja. Notifikasi
    //    kotak masuk TIDAK ikut terhapus, jadi lonceng tidak kosong saat utas dibuka.
    //  - tanpa conversationId: aksi eksplisit "tandai semua notifikasi dibaca"
    //    dari lonceng / kotak masuk.
    const conversationId = toId(body.conversationId);
    if (conversationId) {
      const opened = await openConversation(conversationId, actor);
      if (!opened.ok) return notFound();
      return NextResponse.json({ ok: true, read: opened.read }, { headers: noStore });
    }
    const marked = await markNotificationsRead(actor.key.kind, actor.key.id);
    return NextResponse.json({ ok: true, unread: marked }, { headers: noStore });
  }

  if (action === "typing") {
    if (await guard("typing", actor)) return NextResponse.json({ ok: false }, { headers: noStore });
    const active = await chatTyping(toId(body.conversationId));
    return NextResponse.json({ ok: active }, { headers: noStore });
  }

  return badRequest("Aksi tidak dikenal.");
}
