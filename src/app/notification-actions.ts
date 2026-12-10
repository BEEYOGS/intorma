"use server";

import { revalidatePath } from "next/cache";
import { currentAdmin } from "@/lib/auth";
import { markNotificationsRead, saveNotificationPreferences } from "@/lib/notification-store";
import type { NotificationPreferences } from "@/lib/notification-center";

/** Tandai notifikasi admin sebagai dibaca. Penerima selalu dari sesi. */
export async function markNotificationsReadAction(
  ids?: number[],
): Promise<{ ok: true; updated: number } | { ok: false; error: string }> {
  const admin = await currentAdmin();
  if (!admin?.id) return { ok: false, error: "Sesi admin berakhir. Masuk lagi." };
  const list = Array.isArray(ids) ? ids.filter((id) => Number.isInteger(id) && id > 0) : undefined;
  const updated = await markNotificationsRead("admin", Number(admin.id), list);
  revalidatePath("/admin/notifikasi");
  return { ok: true, updated };
}

/** Preferensi notifikasi admin. Penerima selalu diambil dari sesi, bukan dari klien. */
export async function saveAdminNotificationPreferences(
  prefs: unknown,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await currentAdmin();
  if (!admin?.id) return { ok: false, error: "Sesi admin berakhir. Masuk lagi." };

  const input = (prefs ?? {}) as Record<string, unknown>;
  const normalized: NotificationPreferences = {
    pushEnabled: input.pushEnabled !== false,
    chatPush: input.chatPush !== false,
    orderPush: input.orderPush !== false,
  };
  await saveNotificationPreferences("admin", Number(admin.id), normalized);
  revalidatePath("/admin/notifikasi");
  return { ok: true };
}
