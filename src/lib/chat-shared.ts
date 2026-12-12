/**
 * Kebijakan murni untuk endpoint chat. Modul ini sengaja tidak mengimpor
 * `next/headers`, database, atau web-push supaya bisa diuji unit tanpa
 * lingkungan server, dan supaya route serta lapisan perintah memakai satu
 * sumber kebijakan yang sama.
 */

export type ChatRateAction = "send" | "read" | "typing" | "poll";

/**
 * Batas per pelaku (kind:id), bukan per IP. Satu kantor atau satu Wi-Fi rumah
 * tidak boleh saling menghabiskan kuota, dan satu akun tidak boleh membanjiri
 * ruang pesan. Angka disesuaikan dengan UI: thread memanggil poll tiap 4–15 s.
 */
export const CHAT_RATE_LIMITS: Record<ChatRateAction, { limit: number; windowMs: number }> = {
  send: { limit: 30, windowMs: 60_000 },
  read: { limit: 60, windowMs: 60_000 },
  typing: { limit: 20, windowMs: 60_000 },
  poll: { limit: 120, windowMs: 60_000 },
};

export function chatRateKey(action: ChatRateAction, actor: { kind: string; id: number }): string {
  // Hanya karakter aman; nilai id sudah divalidasi pemanggil sebelum query.
  const kind = actor.kind === "admin" ? "admin" : "customer";
  const id = Number.isInteger(actor.id) && actor.id > 0 ? actor.id : 0;
  return `chat_${action}:${kind}:${id}`;
}
