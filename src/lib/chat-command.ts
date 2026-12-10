import { currentAdmin } from "@/lib/auth";
import { getCustomer } from "@/lib/customer-auth";
import { messagePreview, validateMessage, type ParticipantKey } from "@/lib/chat";
import {
  conversationMuted,
  ensureDirectConversation,
  insertMessage,
  isMember,
  markConversationRead,
  partnerOf,
  setMuted,
  setTyping,
  touchPresence,
  type ChatMessage,
} from "@/lib/chat-store";
import { createNotification, notificationPreferences } from "@/lib/notification-store";
import { pushToRecipient } from "@/lib/push-notifications";
import { sql } from "@/lib/db";

/** Pusat alur chat: satu tempat yang memakai sesi nyata, bukan id dari klien. */

export type ChatActor = {
  key: ParticipantKey;
  href: string;
};

/** Identitas diambil dari cookie sesi; tidak ada parameter yang dipercaya. */
export async function currentChatActor(): Promise<ChatActor | null> {
  const customer = await getCustomer().catch(() => null);
  if (customer) return { key: { kind: "customer", id: customer.id }, href: "/akun/pesan" };
  const admin = await currentAdmin().catch(() => null);
  if (admin && Number.isInteger(admin.id) && Number(admin.id) > 0) {
    return { key: { kind: "admin", id: Number(admin.id) }, href: "/admin/pesan" };
  }
  return null;
}

export function oppositeHref(actor: ChatActor, conversationId: number): string {
  return `${actor.href}/${conversationId}`;
}

export type SendResult =
  | { ok: true; message: ChatMessage; duplicate: boolean }
  | { ok: false; error: string };

/**
 * Kirim pesan. Keanggotaan diverifikasi di database; penerima mendapat entri
 * pusat notifikasi dan (bila mengizinkan) push. Kegagalan push tidak boleh
 * menggagalkan pengiriman pesan.
 */
export async function sendChatMessage(input: {
  conversationId: number;
  body: unknown;
  clientRequestId?: unknown;
}): Promise<SendResult> {
  const actor = await currentChatActor();
  if (!actor) return { ok: false, error: "Sesi berakhir. Silakan masuk lagi." };
  if (!(await isMember(input.conversationId, actor.key))) {
    return { ok: false, error: "Percakapan tidak ditemukan." };
  }
  const validated = validateMessage(input.body, input.clientRequestId ?? null);
  if (!validated.ok) return { ok: false, error: validated.error };

  const result = await insertMessage({
    conversationId: input.conversationId,
    actor: actor.key,
    body: validated.body,
    clientRequestId: validated.clientRequestId,
  });
  if (!result.ok) return { ok: false, error: "Pesan tidak bisa dikirim. Coba lagi." };
  if (result.duplicate) return { ok: true, message: result.message, duplicate: true };

  await notifyPartner(actor, input.conversationId, result.message).catch((error) => {
    console.error("chat notification failed", error instanceof Error ? error.message : "unknown");
  });
  return { ok: true, message: result.message, duplicate: false };
}

async function notifyPartner(
  actor: ChatActor,
  conversationId: number,
  message: ChatMessage,
): Promise<void> {
  const partner = await partnerOf(conversationId, actor.key);
  if (!partner) return;

  const href = partner.kind === "admin"
    ? `/admin/pesan/${conversationId}`
    : `/akun/pesan/${conversationId}`;
  const preview = messagePreview(message.body, 90);

  await createNotification({
    recipient: partner.kind,
    recipientId: partner.id,
    category: "chat",
    title: actor.key.kind === "customer" ? "Pesan baru dari pelanggan" : "Pesan baru dari in.torma",
    body: preview,
    href,
    dedupeKey: null,
  });

  const [preferences, muted] = await Promise.all([
    notificationPreferences(partner.kind, partner.id),
    conversationMuted(conversationId, partner),
  ]);
  await pushToRecipient({
    recipient: partner,
    category: "chat",
    preferences,
    muted,
    title: actor.key.kind === "customer" ? "Pesan baru dari pelanggan" : "Pesan baru dari in.torma",
    body: preview,
    url: href,
  });
}

/** Membuka percakapan: menandai dibaca, memperbarui presence, mengembalikan pesan. */
export async function openConversation(conversationId: number): Promise<{
  ok: boolean;
  read: number;
}> {
  const actor = await currentChatActor();
  if (!actor) return { ok: false, read: 0 };
  if (!(await isMember(conversationId, actor.key))) return { ok: false, read: 0 };
  const read = await markConversationRead(conversationId, actor.key);
  return { ok: true, read };
}

export async function chatHeartbeat(conversationId: number): Promise<boolean> {
  const actor = await currentChatActor();
  if (!actor) return false;
  if (!(await isMember(conversationId, actor.key))) return false;
  await touchPresence(conversationId, actor.key);
  return true;
}

export async function chatTyping(conversationId: number): Promise<boolean> {
  const actor = await currentChatActor();
  if (!actor) return false;
  return setTyping(conversationId, actor.key);
}

export async function chatMute(conversationId: number, minutes: number): Promise<boolean> {
  const actor = await currentChatActor();
  if (!actor) return false;
  return setMuted(conversationId, actor.key, minutes);
}

/** Percakapan langsung pelanggan ini, dibuat bila belum ada. */
export async function ensureCustomerChat(customerId: number): Promise<number | null> {
  if (!Number.isInteger(customerId) || customerId <= 0) return null;
  const admin = await defaultAdminId();
  if (!admin) return null;
  return ensureDirectConversation(customerId, admin);
}

/** Admin aktif yang melayani: role terdekat ke pelanggan lebih dulu. */
async function defaultAdminId(): Promise<number | null> {
  const rows = (await sql.query(
    `select id from admin_accounts where active = true
      order by case role when 'owner' then 0 when 'admin' then 1 when 'cs' then 2 else 3 end, id limit 1`,
    [],
  )) as Array<{ id: number | string }>;
  return rows[0] ? Number(rows[0].id) : null;
}
