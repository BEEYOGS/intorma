"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentAdmin, requireAdminPermission } from "@/lib/auth";
import { currentChatActor, ensureCustomerChat, sendChatMessage } from "@/lib/chat-command";
import { ensureDirectConversation } from "@/lib/chat-store";
import { getCustomer } from "@/lib/customer-auth";
import { validateMessage } from "@/lib/chat";
import { normalizeNotificationPreferences } from "@/lib/notification-center";
import {
  archiveNotification,
  markNotificationsRead,
  saveNotificationPreferences,
} from "@/lib/notification-store";

/**
 * Server action pendek untuk navigasi chat. Semua identitas berasal dari sesi,
 * sehingga tidak ada id pelanggan atau admin dari klien yang dipercaya.
 */

export type StartConversationResult = { ok: true; href: string } | { ok: false; error: string };

/** Pelanggan membuka percakapan dengan admin yang melayani. */
export async function startConversation(): Promise<StartConversationResult> {
  const customer = await getCustomer().catch(() => null);
  if (!customer) return { ok: false, error: "Silakan masuk terlebih dahulu." };
  const conversationId = await ensureCustomerChat(customer.id);
  if (!conversationId) return { ok: false, error: "Belum ada admin aktif untuk menerima pesan." };
  revalidatePath("/admin/pesan");
  return { ok: true, href: `/akun/pesan/${conversationId}` };
}

/** Admin membuka percakapan dengan pelanggan tertentu (id dari halaman admin). */
export async function startAdminConversation(formData: FormData): Promise<StartConversationResult> {
  const guard = await requireAdminPermission("orders.update");
  if ("error" in guard) return { ok: false, error: guard.error };
  const admin = await currentAdmin();
  if (!admin?.id) return { ok: false, error: "Sesi admin berakhir." };

  const customerId = Number(formData.get("customerId"));
  if (!Number.isInteger(customerId) || customerId <= 0) {
    return { ok: false, error: "Pelanggan tidak valid." };
  }
  const conversationId = await ensureDirectConversation(customerId, Number(admin.id));
  if (!conversationId) return { ok: false, error: "Percakapan tidak bisa dibuka." };
  redirect(`/admin/pesan/${conversationId}`);
}

/** Preferensi notifikasi pelanggan; hanya untuk akunnya sendiri. */
export async function saveChatPreferences(
  prefs: unknown,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const customer = await getCustomer().catch(() => null);
  if (!customer) return { ok: false, error: "Silakan masuk terlebih dahulu." };
  const normalized = normalizeNotificationPreferences(prefs);
  await saveNotificationPreferences("customer", customer.id, normalized);
  revalidatePath("/akun/notifikasi");
  return { ok: true };
}

/**
 * Aksi pusat notifikasi pelanggan. Penerima SELALU dari sesi; id notifikasi dari
 * klien hanya dipakai sebagai filter, sehingga id milik orang lain tidak
 * berpengaruh apa pun (tidak ada IDOR).
 */

export async function markNotificationsReadAction(ids?: number[]): Promise<{ ok: boolean }> {
  const customer = await getCustomer().catch(() => null);
  if (!customer) return { ok: false };
  const list = Array.isArray(ids) ? ids.filter((id) => Number.isInteger(id) && id > 0) : undefined;
  await markNotificationsRead("customer", customer.id, list);
  revalidatePath("/akun/notifikasi");
  revalidatePath("/akun");
  return { ok: true };
}

export async function archiveNotificationAction(notificationId: number): Promise<{ ok: boolean }> {
  const customer = await getCustomer().catch(() => null);
  if (!customer) return { ok: false };
  const ok = await archiveNotification("customer", customer.id, Number(notificationId));
  revalidatePath("/akun/notifikasi");
  revalidatePath("/akun");
  return { ok };
}

/** Kirim dari form biasa (tanpa JavaScript) sebagai fallback progresif. */
export async function sendMessageAction(formData: FormData) {
  const actor = await currentChatActor();
  if (!actor) redirect("/masuk");
  const conversationId = Number(formData.get("conversationId"));
  const body = String(formData.get("body") ?? "");
  if (!validateMessage(body).ok) {
    return { ok: false, error: "Pesan kosong atau terlalu panjang." };
  }
  const result = await sendChatMessage({ conversationId, body });
  revalidatePath(actor.href);
  revalidatePath(`${actor.href}/${conversationId}`);
  return result.ok
    ? { ok: true, error: "" }
    : { ok: false, error: result.error };
}

