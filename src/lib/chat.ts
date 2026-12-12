/**
 * Aturan murni chat. Semua keputusan yang menyangkut hak akses dihitung di
 * sini dan diuji terpisah, supaya server tidak bergantung pada data dari klien.
 */

export const MESSAGE_MAX_LENGTH = 4000;
export const MESSAGE_MIN_LENGTH = 1;
/** Indikator mengetik hanya hidup sebentar; tidak pernah disimpan ke DB. */
export const TYPING_TTL_MS = 6_000;
/** Selisih presence dianggap online. Best-effort, bukan bukti sesi aktif. */
export const PRESENCE_TTL_MS = 60_000;
export const PREVIEW_MAX_LENGTH = 120;

export type ParticipantKind = "customer" | "admin";

export type ParticipantKey = {
  kind: ParticipantKind;
  id: number;
};

export function isParticipantKind(value: unknown): value is ParticipantKind {
  return value === "customer" || value === "admin";
}

export function isPositiveId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function participantKey(kind: ParticipantKind, id: number): string {
  return `${kind}:${id}`;
}

/**
 * Kunci kanonik percakapan langsung: bagian customer selalu lebih dulu, jadi
 * pasangan yang sama menghasilkan kunci yang sama dari arah mana pun.
 */
export function directConversationKey(customerId: number, adminId: number): string {
  if (!isPositiveId(customerId) || !isPositiveId(adminId)) return "";
  return `c${customerId}:a${adminId}`;
}

export function sameParticipant(a: ParticipantKey, b: ParticipantKey): boolean {
  return a.kind === b.kind && a.id === b.id;
}

/** Server menghitung keanggotaan; nilai dari klien tidak pernah dipercaya. */
export function isConversationMember(
  actor: ParticipantKey,
  members: readonly ParticipantKey[],
): boolean {
  if (!isPositiveId(actor.id)) return false;
  return members.some((member) => sameParticipant(member, actor));
}

export type MessageDraft = { body: string; clientRequestId: string | null };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function cleanClientRequestId(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return UUID_RE.test(text) ? text.toLowerCase() : null;
}

/**
 * Normalisasi pesan: CRLF diseragamkan, spasi berlebih di ujung dibuang, dan
 * baris kosong di awal/akhir dihapus. Isi pesan tidak diedit karena itu data
 * pengguna; rendering-nya yang di-escape, bukan teksnya yang diubah.
 */
export function normalizeMessageBody(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

export type MessageValidation =
  | { ok: true; body: string; clientRequestId: string | null }
  | { ok: false; error: string };

export function validateMessage(
  rawBody: unknown,
  rawClientRequestId: unknown = null,
): MessageValidation {
  const body = normalizeMessageBody(rawBody);
  if (!body) return { ok: false, error: "Pesan tidak boleh kosong." };
  // Dihitung dalam code point supaya emoji tidak dihitung dua kali.
  const length = Array.from(body).length;
  if (length > MESSAGE_MAX_LENGTH) {
    return { ok: false, error: `Pesan maksimal ${MESSAGE_MAX_LENGTH} karakter.` };
  }
  return { ok: true, body, clientRequestId: cleanClientRequestId(rawClientRequestId) };
}

/** Potongan aman untuk daftar percakapan dan notifikasi push. */
export function messagePreview(value: unknown, max = PREVIEW_MAX_LENGTH): string {
  const flat = normalizeMessageBody(value).replace(/\s+/g, " ");
  if (!flat) return "";
  const chars = Array.from(flat);
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : flat;
}

export type TypingState = { typingUntil: string | Date | null | undefined };

/** Efek samping mengetik yang basi tidak boleh membuat pengguna tampak mengetik. */
export function isTypingActive(state: TypingState, now: Date): boolean {
  const until = state.typingUntil ? new Date(state.typingUntil).getTime() : NaN;
  if (!Number.isFinite(until)) return false;
  return until > now.getTime();
}

export function isOnline(lastSeenAt: string | Date | null | undefined, now: Date): boolean {
  const seen = lastSeenAt ? new Date(lastSeenAt).getTime() : NaN;
  if (!Number.isFinite(seen)) return false;
  const delta = now.getTime() - seen;
  return delta >= 0 && delta <= PRESENCE_TTL_MS;
}

/**
 * Unread dihitung dari waktu baca terakhir, bukan dari baris per notifikasi,
 * supaya satu percakapan aktif tidak menulis ulang ribuan baris.
 */
export function unreadCount(
  lastReadAt: string | Date | null | undefined,
  messageTotal: number,
  messageTotalAfterRead: number,
): number {
  if (!Number.isFinite(messageTotal) || !Number.isFinite(messageTotalAfterRead)) return 0;
  const unread = Math.max(0, messageTotal - messageTotalAfterRead);
  if (!lastReadAt) return Math.max(0, messageTotal);
  return unread;
}

export function isMuted(mutedUntil: string | Date | null | undefined, now: Date): boolean {
  if (!mutedUntil) return false;
  const until = new Date(mutedUntil).getTime();
  return Number.isFinite(until) && until > now.getTime();
}

/** Jumlah pesan per halaman riwayat (spesifikasi §6.3: 30–50). */
export const MESSAGE_PAGE_SIZE = 40;

export type MessageCursor = { id: number; direction: "older" | "newer" } | null;

/**
 * Kursor riwayat memakai id pesan (bigserial, monoton naik) supaya paginasi
 * stabil walau ada pesan baru masuk di antara dua permintaan.
 * - `before=<id>` memuat pesan yang lebih lama (gulir ke atas).
 * - `after=<id>`  memuat pesan yang lebih baru (polling/reconnect).
 * Bila keduanya dikirim, `after` menang agar polling tidak pernah melompat.
 */
export function parseMessageCursor(params: {
  before?: unknown;
  after?: unknown;
}): MessageCursor {
  const after = toCursorId(params.after);
  if (after) return { id: after, direction: "newer" };
  const before = toCursorId(params.before);
  if (before) return { id: before, direction: "older" };
  return null;
}

function toCursorId(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  let raw = value;
  if (typeof raw === "string") {
    raw = raw.trim();
    if (!raw) return null;
  }
  // Hanya angka desimal: Number("0x10") atau Number("1e5") tidak boleh menjadi kursor.
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const text = String(raw);
  if (!/^\d{1,15}$/.test(text)) return null;
  return isPositiveId(Number(text)) ? Number(text) : null;
}

/** Halaman riwayat dari database diubah ke urutan kronologis untuk render. */
export function chronological<T extends { id: number }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.id - b.id);
}

/** Ada lagi pesan lebih lama? Server mengirim `limit + 1` baris untuk mengetahuinya. */
export function hasOlderPage(fetched: number, limit: number): boolean {
  return Number.isFinite(fetched) && Number.isFinite(limit) && fetched > limit;
}

export type MessageStatus = "pending" | "sent" | "delivered" | "read" | "failed";

/**
 * Status dari kolom sungguhan. `sent` hanya berarti sudah tersimpan di server;
 * `delivered`/`read` butuh tanda terima dari penerima.
 */
export function messageStatus(message: {
  created_at?: string | Date;
  createdAt?: string | Date;
  delivered_at?: string | Date | null;
  deliveredAt?: string | Date | null;
  read_at?: string | Date | null;
  readAt?: string | Date | null;
}): MessageStatus {
  if (message.read_at || message.readAt) return "read";
  if (message.delivered_at || message.deliveredAt) return "delivered";
  return message.created_at || message.createdAt ? "sent" : "pending";
}

export type SafeLink = { text: string; href?: string };

const LINK_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

/** Buang karakter penutup yang biasanya bukan bagian URL (tanda baca kalimat). */
function trimTrailingPunctuation(url: string): string {
  let value = url;
  while (value.length > 0 && /[).,!?;:]$/.test(value)) {
    const open = (value.match(/\(/g) ?? []).length;
    const close = (value.match(/\)/g) ?? []).length;
    if (value.endsWith(")") && close > open) value = value.slice(0, -1);
    else if (value.endsWith(")")) break;
    else value = value.slice(0, -1);
  }
  return value;
}

export function safeHref(raw: string): string | null {
  try {
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Memecah teks menjadi potongan teks serta tautan http(s). Tidak pernah
 * menghasilkan HTML; komponen memakai elemen anak React sehingga teks aman.
 */
export function linkifyMessage(body: string): SafeLink[] {
  const segments: SafeLink[] = [];
  let cursor = 0;
  for (const match of body.matchAll(LINK_RE)) {
    const start = match.index ?? 0;
    const candidate = trimTrailingPunctuation(match[0]);
    const href = safeHref(candidate);
    if (!href) continue;
    if (start > cursor) segments.push({ text: body.slice(cursor, start) });
    segments.push({ text: candidate, href });
    cursor = start + candidate.length;
  }
  if (cursor < body.length) segments.push({ text: body.slice(cursor) });
  return segments;
}

/** Nama aman untuk partisipan tanpa akun yang masih ada. */
export function participantLabel(name: unknown, kind: ParticipantKind): string {
  const text = typeof name === "string" ? name.trim().slice(0, 80) : "";
  if (text) return text;
  return kind === "admin" ? "Tim in.torma" : "Pelanggan";
}
