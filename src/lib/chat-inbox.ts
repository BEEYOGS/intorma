/**
 * Logika murni untuk inbox percakapan (chat) di sisi klien.
 *
 * Semua perilaku yang mudah rusak tanpa terlihat — pencocokan nomor WA dengan
 * awalan 0/+62, pengurutan sematan, pengelompokan gelembung per hari, kutipan
 * balasan yang kompatibel WhatsApp, serta penyimpanan draf/sematan — ditulis
 * di sini agar bisa diuji tanpa browser. Komponen `ChatWorkspace` hanya
 * merender hasil fungsi-fungsi ini.
 */
import { formatWaDisplay, normalizeWA } from './format';
import type { ChatConversation, ChatMessage, ChatSender } from './types';

export type ChatMode = 'admin' | 'customer';
export type ChatFilter =
  | 'all'
  | 'unread'
  | 'unreplied'
  | 'favorite'
  | 'open'
  | 'closed'
  | 'archived';

export const CHAT_FILTERS: ReadonlyArray<{ key: ChatFilter; label: string }> = [
  { key: 'all', label: 'Semua' },
  { key: 'unread', label: 'Belum dibaca' },
  { key: 'unreplied', label: 'Belum dibalas' },
  { key: 'favorite', label: 'Favorit' },
  { key: 'open', label: 'Aktif' },
  { key: 'closed', label: 'Ditutup' },
  { key: 'archived', label: 'Arsip' },
];

export const CHAT_LIST_LABELS = [
  'Order Baru',
  'Desain',
  'Menunggu Bayar',
  'Lunas',
  'Selesai',
  'VIP',
] as const;

export const CHAT_ASSIGNEE_PRESETS = [
  'Owner',
  'Admin CS',
  'Desainer',
  'Kasir',
] as const;

export function isConversationUnread(
  conversation: Pick<ChatConversation, 'unread_count' | 'manual_unread'>,
): boolean {
  return conversation.unread_count > 0 || Boolean(conversation.manual_unread);
}

export function isConversationUnreplied(
  conversation: Pick<ChatConversation, 'last_sender'>,
): boolean {
  return conversation.last_sender === 'customer';
}

export function isConversationMuted(
  conversation: Pick<ChatConversation, 'muted_until'>,
  nowMs = Date.now(),
): boolean {
  if (!conversation.muted_until) return false;
  const ts = new Date(conversation.muted_until).getTime();
  return !Number.isNaN(ts) && ts > nowMs;
}

export function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Varian digit nomor untuk pencarian: ketikan `0812…`, `+62 812…`, `812…`,
 * atau `62812…` semuanya harus menemukan percakapan yang tersimpan `62812…`.
 */
export function phoneSearchVariants(query: string): string[] {
  const digits = String(query ?? '').replace(/\D/g, '');
  if (!digits) return [];
  const variants = new Set<string>([digits]);
  if (digits.startsWith('0')) variants.add(`62${digits.slice(1)}`);
  if (digits.startsWith('8')) variants.add(`62${digits}`);
  if (digits.startsWith('62')) variants.add(`0${digits.slice(2)}`);
  const normalized = normalizeWA(digits);
  if (normalized) variants.add(normalized);
  return [...variants].filter(Boolean);
}

export function matchesConversationSearch(
  conversation: Pick<
    ChatConversation,
    'customer_name' | 'customer_wa' | 'subject' | 'last_message'
  >,
  query: string,
): boolean {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  const haystack = normalizeSearchText(
    [
      conversation.customer_name,
      conversation.customer_wa,
      formatWaDisplay(conversation.customer_wa),
      conversation.subject,
      conversation.last_message,
    ].join(' '),
  );
  if (haystack.includes(needle)) return true;
  const waDigits = String(conversation.customer_wa ?? '').replace(/\D/g, '');
  if (!waDigits) return false;
  return phoneSearchVariants(query).some((variant) => variant.length >= 2 && waDigits.includes(variant));
}

export interface ConversationQueryOptions {
  query?: string;
  filter?: ChatFilter;
  pinnedIds?: ReadonlySet<string> | readonly string[];
}

export function filterAndSortConversations(
  conversations: readonly ChatConversation[],
  options: ConversationQueryOptions = {},
): ChatConversation[] {
  const filter = options.filter ?? 'all';
  const pinned =
    options.pinnedIds instanceof Set ? options.pinnedIds : new Set(options.pinnedIds ?? []);
  const filtered = conversations.filter((conversation) => {
    const isArchived = Boolean(conversation.archived);
    if (filter === 'archived') {
      if (!isArchived) return false;
    } else if (isArchived) {
      return false;
    }
    if (filter === 'unread' && !isConversationUnread(conversation)) return false;
    if (filter === 'unreplied' && !isConversationUnreplied(conversation)) return false;
    if (filter === 'favorite' && !conversation.favorite) return false;
    if (filter === 'open' && conversation.status !== 'open') return false;
    if (filter === 'closed' && conversation.status !== 'closed') return false;
    return matchesConversationSearch(conversation, options.query ?? '');
  });
  const timestamp = (iso: string) => {
    const value = new Date(iso).getTime();
    return Number.isNaN(value) ? -Infinity : value;
  };
  return [...filtered].sort((a, b) => {
    const aPinned = a.pinned || pinned.has(a.id) ? 1 : 0;
    const bPinned = b.pinned || pinned.has(b.id) ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    const byTime = timestamp(b.last_message_at) - timestamp(a.last_message_at);
    if (byTime !== 0) return byTime;
    return a.id.localeCompare(b.id);
  });
}

export function conversationFilterCounts(
  conversations: readonly ChatConversation[],
): Record<ChatFilter, number> {
  const active = conversations.filter((c) => !c.archived);
  return {
    all: active.length,
    unread: active.filter((conversation) => isConversationUnread(conversation)).length,
    unreplied: active.filter((conversation) => isConversationUnreplied(conversation)).length,
    favorite: active.filter((conversation) => Boolean(conversation.favorite)).length,
    open: active.filter((conversation) => conversation.status === 'open').length,
    closed: active.filter((conversation) => conversation.status === 'closed').length,
    archived: conversations.filter((c) => Boolean(c.archived)).length,
  };
}

const AVATAR_TONES = [
  'bg-[#3d1f2f] text-[#f4b6d0] border-[#5f3049]',
  'bg-[#163128] text-[#9de6c8] border-[#255243]',
  'bg-[#1b2944] text-[#b4ccff] border-[#2d436e]',
  'bg-[#3a2a18] text-[#f3cfa0] border-[#5c4225]',
  'bg-[#15313a] text-[#a0e1f0] border-[#234f5e]',
  'bg-[#2b2240] text-[#d2c1ff] border-[#453766]',
] as const;

export function avatarToneClass(seed: string): string {
  const s = String(seed ?? '');
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function initials(name: string): string {
  const cleaned = String(name ?? '').trim();
  if (!cleaned) return 'IN';
  if (/^[+\d\s\-().]+$/.test(cleaned)) {
    const digits = cleaned.replace(/\D/g, '');
    return digits.slice(-2) || 'WA';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IN';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

const GENERIC_PLACEHOLDER_NAMES = new Set([
  'pelanggan',
  'pelanggan wa',
  'tanpa nama',
  'unknown',
  'customer',
  'kontak wa',
]);

export function isPlaceholderName(value: unknown): boolean {
  const clean = String(value ?? '').trim();
  if (!clean) return true;
  if (GENERIC_PLACEHOLDER_NAMES.has(clean.toLowerCase())) return true;
  if (/@(s\.whatsapp\.net|lid|g\.us|c\.us|newsletter)$/i.test(clean)) return true;
  if (/^[+\d\s\-().]+$/.test(clean)) return true;
  return false;
}

export function waMessageIdFromClientId(clientMessageId: string | null | undefined): string | null {
  const raw = String(clientMessageId ?? '').trim();
  if (!raw.startsWith('wa-')) return null;
  const id = raw.slice(3).trim();
  return id || null;
}

export type ResolvedReceipt = 'pending' | 'sent' | 'delivered' | 'read';

/**
 * Hitung status centang pesan keluar secara akurat ala WhatsApp:
 * - `pending`: masih dikirim dari browser
 * - `read`: centang dua biru (dikonfirmasi GoWA ack `read` atau `created_at <= peer_last_read_at`)
 * - `delivered`: centang dua abu-abu (dikonfirmasi ack `delivered` atau ID `wa-`)
 * - `sent`: centang satu abu-abu (tersimpan di server, belum diterima/dibaca)
 */
/**
 * Bersihkan duplikat pesan studio lama yang sempat tercatat dua kali saat
 * balasan dashboard (UUID) ter-echo balik oleh webhook GoWA (`wa-...`).
 * Pesan WA asli dipertahankan agar status centang biru tetap akurat; pesan
 * kembar yang sama-sama berasal dari HP (keduanya berawalan `wa-`) tidak dihapus.
 */
export function dedupeEchoMessages(messages: readonly ChatMessage[]): ChatMessage[] {
  const waStudio = messages.filter(
    (m) =>
      m.sender === 'studio' &&
      !m.deleted_at &&
      Boolean(waMessageIdFromClientId(m.client_message_id)) &&
      Boolean(m.body.trim()),
  );
  if (waStudio.length === 0) return [...messages];
  const dropIds = new Set<string>();
  for (const m of messages) {
    if (m.sender !== 'studio' || m.deleted_at) continue;
    if (m.id.startsWith('local-')) continue;
    if (waMessageIdFromClientId(m.client_message_id)) continue;
    const text = m.body.trim();
    if (!text) continue;
    const t = new Date(m.created_at).getTime();
    if (Number.isNaN(t)) continue;
    const hasWaTwin = waStudio.some((w) => {
      if (w.id === m.id || w.body.trim() !== text) return false;
      const wt = new Date(w.created_at).getTime();
      return !Number.isNaN(wt) && Math.abs(wt - t) <= 120_000;
    });
    if (hasWaTwin) dropIds.add(m.id);
  }
  return dropIds.size === 0 ? [...messages] : messages.filter((m) => !dropIds.has(m.id));
}

export function resolveMessageReceipt(
  message: Pick<ChatMessage, 'id' | 'client_message_id' | 'created_at' | 'receipt_status'>,
  peerLastReadAt: string | null | undefined,
  pending = false,
): ResolvedReceipt {
  if (pending || message.id.startsWith('local-')) return 'pending';
  if (message.receipt_status === 'read') return 'read';
  if (peerLastReadAt) {
    const peerMs = new Date(peerLastReadAt).getTime();
    const msgMs = new Date(message.created_at).getTime();
    if (!Number.isNaN(peerMs) && !Number.isNaN(msgMs) && peerMs > 0 && msgMs <= peerMs) {
      return 'read';
    }
  }
  if (message.receipt_status === 'delivered') return 'delivered';
  if (waMessageIdFromClientId(message.client_message_id)) return 'delivered';
  return 'sent';
}

export interface PresenceDisplay {
  label: string;
  tone: 'live' | 'muted' | 'none';
}

/** Format status online / mengetik / terakhir dilihat (WIB) ala WhatsApp Web. */
export function formatPresenceStatus(
  conversation: Pick<
    ChatConversation,
    'presence_state' | 'presence_updated_at' | 'last_seen_at'
  >,
  now: number = Date.now(),
): PresenceDisplay {
  const updatedMs = conversation.presence_updated_at
    ? new Date(conversation.presence_updated_at).getTime()
    : NaN;
  const freshPresence = !Number.isNaN(updatedMs) && now - updatedMs <= 20_000;
  const onlinePresence = !Number.isNaN(updatedMs) && now - updatedMs <= 120_000;
  if (freshPresence && conversation.presence_state === 'composing') {
    return { label: 'mengetik…', tone: 'live' };
  }
  if (freshPresence && conversation.presence_state === 'recording') {
    return { label: 'merekam audio…', tone: 'live' };
  }
  if (onlinePresence && conversation.presence_state === 'available') {
    return { label: 'online', tone: 'live' };
  }
  if (!conversation.last_seen_at) return { label: '', tone: 'none' };
  const seen = new Date(conversation.last_seen_at);
  if (Number.isNaN(seen.getTime())) return { label: '', tone: 'none' };
  if (now - seen.getTime() <= 120_000) return { label: 'online', tone: 'live' };
  const clock = messageClock(conversation.last_seen_at);
  const nowDate = new Date(now);
  const today = dayKey(nowDate.toISOString());
  const yesterday = dayKey(
    new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - 1, 12).toISOString(),
  );
  const seenKey = dayKey(conversation.last_seen_at);
  if (seenKey === today) {
    return { label: `terakhir dilihat hari ini pukul ${clock}`, tone: 'muted' };
  }
  if (seenKey === yesterday) {
    return { label: `terakhir dilihat kemarin pukul ${clock}`, tone: 'muted' };
  }
  const dateLabel = seen.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  return { label: `terakhir dilihat ${dateLabel} pukul ${clock}`, tone: 'muted' };
}

export function canEditMessage(
  message: Pick<ChatMessage, 'created_at' | 'deleted_at' | 'id'>,
  now: number = Date.now(),
): boolean {
  if (message.deleted_at || message.id.startsWith('local-')) return false;
  const createdMs = new Date(message.created_at).getTime();
  if (Number.isNaN(createdMs)) return false;
  return now - createdMs <= 15 * 60_000;
}

export function displayConversationName(
  conversation: Pick<ChatConversation, 'customer_name' | 'customer_wa' | 'wa_name'>,
  mode: ChatMode,
): string {
  if (mode === 'customer') return 'Tim in.torma';
  const waName = String(conversation.wa_name ?? '').trim();
  if (waName && !isPlaceholderName(waName)) return waName;
  const name = String(conversation.customer_name ?? '').trim();
  if (name && !isPlaceholderName(name)) return name;
  return formatWaDisplay(conversation.customer_wa) || 'Pelanggan';
}

export function flattenPreview(value: string, maxLength = 120): string {
  const flat = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  return flat.length > maxLength ? `${flat.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…` : flat;
}

const FORWARDED_PREFIX_RE = /^\[Diteruskan\](?:\r?\n([\s\S]*))?$/i;

export function parseForwardedMarker(body: string): { forwarded: boolean; body: string } {
  const raw = String(body ?? '').trim();
  const match = FORWARDED_PREFIX_RE.exec(raw);
  if (!match) return { forwarded: false, body: String(body ?? '') };
  return { forwarded: true, body: String(match[1] ?? '').trim() };
}

export function conversationPreview(
  conversation: Pick<ChatConversation, 'last_message'>,
): string {
  const stripped = parseForwardedMarker(String(conversation.last_message ?? '')).body.trim();
  if (!stripped) return 'Belum ada pesan';
  const parsed = parseReplyQuote(stripped);
  const text = flattenPreview(stripWaFormatting(parsed ? parsed.body || parsed.text : stripped));
  return text || 'Belum ada pesan';
}

export function dayKey(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function dayLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const todayKey = dayKey(now.toISOString());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  const key = dayKey(iso);
  if (key === todayKey) return 'Hari ini';
  if (key === dayKey(yesterday.toISOString())) return 'Kemarin';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

export interface TimelineMessage<T extends ChatMessage = ChatMessage> {
  message: T;
  firstInGroup: boolean;
  lastInGroup: boolean;
}

export interface MessageDayGroup<T extends ChatMessage = ChatMessage> {
  key: string;
  label: string;
  items: Array<TimelineMessage<T>>;
}

const GROUP_GAP_MS = 5 * 60_000;

/**
 * Kelompokkan pesan per hari lalu per pengirim berdekatan (maks. 5 menit).
 * Urutan selalu deterministik berdasarkan waktu kirim lalu id.
 */
export function groupMessagesByDay<T extends ChatMessage>(
  messages: readonly T[],
  now: Date = new Date(),
  maxGapMs: number = GROUP_GAP_MS,
): Array<MessageDayGroup<T>> {
  const ordered = [...messages].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  const groups: Array<MessageDayGroup<T>> = [];
  const dateOf = (iso: string) => {
    const value = new Date(iso).getTime();
    return Number.isNaN(value) ? null : value;
  };
  const sameGroup = (prev: T, next: T): boolean => {
    if (prev.sender !== next.sender) return false;
    const a = dateOf(prev.created_at);
    const b = dateOf(next.created_at);
    if (a === null || b === null) return false;
    return Math.abs(b - a) <= maxGapMs;
  };
  for (const message of ordered) {
    const key = dayKey(message.created_at) || 'unknown';
    let day = groups[groups.length - 1];
    if (!day || day.key !== key) {
      day = { key, label: dayLabel(message.created_at, now), items: [] };
      groups.push(day);
    }
    const previous = day.items[day.items.length - 1];
    const grouped = previous ? sameGroup(previous.message, message) : false;
    if (previous && grouped) previous.lastInGroup = false;
    day.items.push({ message, firstInGroup: !grouped, lastInGroup: true });
  }
  return groups;
}

export interface UnreadDividerMarker {
  /** ID pesan pertama yang belum dibaca di jendela pesan yang dimuat. */
  firstUnreadId: string;
  /** Jumlah pesan masuk yang dihitung server saat percakapan dibuka. */
  count: number;
}

/**
 * Tentukan batas pemisah "N pesan belum dibaca" ala WhatsApp Web dari jendela
 * pesan yang baru dimuat. Perhitungan meniru server: pesan dari lawan bicara
 * (bukan pesan sendiri dan bukan pesan sistem `ord-`). Bila jumlah belum
 * dibaca melebihi pesan lawan bicara yang termuat, pemisah diletakkan sebelum
 * pesan lawan bicara paling awal di jendela ini agar tidak pernah menunjuk
 * pesan yang salah.
 */
export function findUnreadDivider<T extends ChatMessage>(
  messages: readonly T[],
  unreadCount: number,
  ownSender: ChatSender,
): UnreadDividerMarker | null {
  const count = Math.floor(Number(unreadCount) || 0);
  if (count <= 0) return null;
  const incoming = [...messages]
    .filter(
      (message) =>
        message.sender !== ownSender &&
        !(message.client_message_id ?? '').startsWith('ord-'),
    )
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  if (incoming.length === 0) return null;
  const index = Math.max(0, incoming.length - count);
  return { firstUnreadId: incoming[index].id, count };
}

/**
 * Gabungkan pesan server/optimistic tanpa duplikat. Placeholder lokal
 * (`local-<clientMessageId>`) digantikan pesan server dengan
 * `client_message_id` yang sama walau id-nya berbeda.
 */
export function mergeMessages(current: readonly ChatMessage[], incoming: readonly ChatMessage[]): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  for (const message of current) map.set(message.id, message);
  for (const message of incoming) {
    if (message.client_message_id) {
      for (const [id, existing] of map) {
        if (existing.id !== message.id && existing.client_message_id === message.client_message_id) {
          map.delete(id);
        }
      }
    }
    map.set(message.id, message);
  }
  return [...map.values()].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

export interface ReplyQuote {
  author: string;
  text: string;
}

export interface ParsedReplyQuote extends ReplyQuote {
  body: string;
}

export const REPLY_QUOTE_MAX = 140;

export function quoteSnippet(text: string, maxLength: number = REPLY_QUOTE_MAX): string {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return 'Lampiran';
  return flat.length > maxLength
    ? `${flat.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`
    : flat;
}

export function sanitizeQuoteAuthor(author: string, fallback: string = 'Pengguna'): string {
  const flat = String(author ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/:/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.slice(0, 60) || fallback;
}

/**
 * Format kutipan yang sama dengan kebiasaan WhatsApp (`> Nama: potongan` lalu
 * baris kosong dan isi balasan) sehingga pesan tetap terbaca di kanal WA.
 */
export function formatReplyQuote(quote: ReplyQuote, body: string): string {
  const author = sanitizeQuoteAuthor(quote.author);
  const snippet = quoteSnippet(quote.text);
  const rest = String(body ?? '')
    .replace(/\r\n?/g, '\n')
    .trim();
  return rest ? `> ${author}: ${snippet}\n\n${rest}` : `> ${author}: ${snippet}`;
}

export function parseReplyQuote(body: string): ParsedReplyQuote | null {
  const text = String(body ?? '')
    .replace(/\r\n?/g, '\n')
    .trim();
  const match = /^> ([^\n:]{1,60}): ([^\n]{1,200})(?:\n\n([\s\S]+))?$/.exec(text);
  if (!match) return null;
  return {
    author: match[1].trim(),
    text: match[2].trim(),
    body: (match[3] ?? '').trim(),
  };
}

/**
 * Satu potongan teks WhatsApp yang sudah diformat. Semua isi dikembalikan
 * sebagai teks biasa (bukan HTML) agar React tetap meng-escape teks pengguna.
 */
export interface WaTextSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  strike: boolean;
  mono: boolean;
  href?: string;
}

type WaInlineMark = '*' | '_' | '~';

const WA_INLINE_MARKS = new Set<string>(['*', '_', '~']);
const WA_WORD_CHAR = /[A-Za-z0-9]/;
const WA_URL_PATTERN = /(https?:\/\/[^\s<>"'`]+|www\.[^\s<>"'`]+)/gi;
const WA_PHONE_PATTERN = /(?<![A-Za-z0-9/])(?:\+62|62|0)[\s-]?8\d{1,3}[\s-]?\d{3,4}[\s-]?\d{3,5}(?![A-Za-z0-9])/g;

type WaInlineFlags = Pick<WaTextSegment, 'bold' | 'italic' | 'strike'>;

function makeWaSegment(
  text: string,
  flags: Pick<WaTextSegment, 'bold' | 'italic' | 'strike' | 'mono'>,
  href?: string,
): WaTextSegment {
  const segment: WaTextSegment = { text, ...flags };
  if (href) segment.href = href;
  return segment;
}

function sameWaFlags(a: WaTextSegment, b: WaTextSegment): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.strike === b.strike &&
    a.mono === b.mono &&
    (a.href ?? '') === (b.href ?? '')
  );
}

function pushWaSegment(out: WaTextSegment[], segment: WaTextSegment): void {
  if (!segment.text) return;
  const prev = out[out.length - 1];
  if (prev && sameWaFlags(prev, segment)) {
    prev.text += segment.text;
    return;
  }
  out.push(segment);
}

function parseWaInline(text: string, base: WaInlineFlags): WaTextSegment[] {
  if (!text) return [];
  const out: WaTextSegment[] = [];
  let plain = '';
  const flushPlain = () => {
    if (!plain) return;
    pushWaSegment(out, makeWaSegment(plain, { ...base, mono: false }));
    plain = '';
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    if (!WA_INLINE_MARKS.has(ch)) {
      plain += ch;
      i += 1;
      continue;
    }
    const prev = i > 0 ? (text[i - 1] as string) : '';
    const next = i + 1 < text.length ? (text[i + 1] as string) : '';
    const canOpen =
      Boolean(next) && !/\s/.test(next) && next !== ch && (!prev || !WA_WORD_CHAR.test(prev));
    if (!canOpen) {
      plain += ch;
      i += 1;
      continue;
    }
    const marker = ch as WaInlineMark;
    let close = -1;
    for (let j = i + 1; j < text.length; j += 1) {
      if (text[j] !== marker) continue;
      const before = text[j - 1] as string;
      const after = j + 1 < text.length ? (text[j + 1] as string) : '';
      if (!before || /\s/.test(before) || before === marker) continue;
      if (after && WA_WORD_CHAR.test(after)) continue;
      close = j;
      break;
    }
    if (close < 0) {
      // Penanda tanpa pasangan tetap ditampilkan apa adanya (seperti WhatsApp).
      plain += ch;
      i += 1;
      continue;
    }
    flushPlain();
    const innerFlags: WaInlineFlags = {
      ...base,
      bold: base.bold || marker === '*',
      italic: base.italic || marker === '_',
      strike: base.strike || marker === '~',
    };
    for (const segment of parseWaInline(text.slice(i + 1, close), innerFlags)) {
      pushWaSegment(out, segment);
    }
    i = close + 1;
  }
  flushPlain();
  return out;
}

/** Urai format teks WhatsApp: `*tebal*`, `_miring_`, `~coret~`, dan ```mono```. */
export function parseWaFormatting(text: string): WaTextSegment[] {
  const source = String(text ?? '');
  if (!source) return [];
  const out: WaTextSegment[] = [];
  let inline = '';
  let cursor = 0;
  const flushInline = () => {
    if (!inline) return;
    for (const segment of parseWaInline(inline, { bold: false, italic: false, strike: false })) {
      pushWaSegment(out, segment);
    }
    inline = '';
  };
  while (cursor < source.length) {
    const fence = source.indexOf('```', cursor);
    if (fence < 0) {
      inline += source.slice(cursor);
      break;
    }
    const close = source.indexOf('```', fence + 3);
    const content = close >= 0 ? source.slice(fence + 3, close) : '';
    if (close < 0 || !content.trim()) {
      inline += source.slice(cursor, fence + 3);
      cursor = fence + 3;
      continue;
    }
    inline += source.slice(cursor, fence);
    flushInline();
    pushWaSegment(out, makeWaSegment(content, { bold: false, italic: false, strike: false, mono: true }));
    cursor = close + 3;
  }
  flushInline();
  return out;
}

function trimUrlTail(raw: string): string {
  let url = raw;
  for (;;) {
    let next = url.replace(/[.,;:!?]+$/u, '');
    const closer = next.endsWith(')') ? ')' : next.endsWith(']') ? ']' : next.endsWith('}') ? '}' : '';
    if (closer) {
      const open = closer === ')' ? '(' : closer === ']' ? '[' : '{';
      const opens = next.split(open).length - 1;
      const closes = next.split(closer).length - 1;
      if (closes > opens) next = next.slice(0, -1);
    }
    if (next === url) return next;
    url = next;
  }
}

function phoneifyPlainText(
  text: string,
  flags: Pick<WaTextSegment, 'bold' | 'italic' | 'strike' | 'mono'>,
): WaTextSegment[] {
  const out: WaTextSegment[] = [];
  const re = new RegExp(WA_PHONE_PATTERN.source, WA_PHONE_PATTERN.flags);
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const raw = match[0];
    const digits = normalizeWA(raw);
    if (digits.length < 10 || digits.length > 15) continue;
    const start = match.index;
    if (start > last) {
      pushWaSegment(out, makeWaSegment(text.slice(last, start), flags));
    }
    pushWaSegment(out, makeWaSegment(raw, flags, `https://wa.me/${digits}`));
    last = start + raw.length;
  }
  if (last < text.length) {
    pushWaSegment(out, makeWaSegment(text.slice(last), flags));
  }
  return out;
}

function linkifyWaSegment(segment: WaTextSegment): WaTextSegment[] {
  if (segment.mono || !segment.text) return [segment];
  const out: WaTextSegment[] = [];
  const flags = {
    bold: segment.bold,
    italic: segment.italic,
    strike: segment.strike,
    mono: segment.mono,
  };
  const re = new RegExp(WA_URL_PATTERN.source, WA_URL_PATTERN.flags);
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(segment.text)) !== null) {
    const raw = match[0];
    const url = trimUrlTail(raw);
    if (!url) continue;
    const start = match.index;
    if (start > last) {
      for (const piece of phoneifyPlainText(segment.text.slice(last, start), flags)) {
        pushWaSegment(out, piece);
      }
    }
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    pushWaSegment(out, makeWaSegment(url, flags, href));
    const rest = raw.slice(url.length);
    if (rest) {
      for (const piece of phoneifyPlainText(rest, flags)) pushWaSegment(out, piece);
    }
    last = start + raw.length;
  }
  if (last < segment.text.length) {
    for (const piece of phoneifyPlainText(segment.text.slice(last), flags)) {
      pushWaSegment(out, piece);
    }
  }
  return out;
}

/** Urai teks WhatsApp lengkap: format inline, blok mono, dan tautan yang aman (http/https). */
export function parseWaText(text: string): WaTextSegment[] {
  const out: WaTextSegment[] = [];
  for (const segment of parseWaFormatting(text)) {
    for (const part of linkifyWaSegment(segment)) pushWaSegment(out, part);
  }
  return out;
}

/** Teks tampilan tanpa penanda format — dipakai pratinjau daftar percakapan. */
export function stripWaFormatting(text: string): string {
  return parseWaText(text)
    .map((segment) => segment.text)
    .join('');
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fileKindLabel(mime: string): string {
  const value = String(mime ?? '').toLowerCase();
  if (value.startsWith('image/')) return 'Gambar';
  if (value.startsWith('video/')) return 'Video';
  if (value.startsWith('audio/')) return 'Audio';
  if (value === 'application/pdf' || value.startsWith('text/')) return 'Dokumen';
  return 'Berkas';
}

export interface FileFormatBadgeMeta {
  ext: string;
  label: string;
  boxClass: string;
  tagClass: string;
}

/**
 * Badge format berkas percetakan & arsip (ZIP, CDR, PSD, AI, PDF, SVG, XLSX, dll.)
 * agar kartu dokumen di inbox jauh lebih informatif daripada satu ikon abu-abu generik.
 */
export function fileFormatBadge(name?: string | null, mime?: string | null): FileFormatBadgeMeta {
  const cleanName = String(name ?? '').trim().toLowerCase();
  const extMatch = /\.([a-z0-9]{1,5})$/i.exec(cleanName);
  const rawExt = extMatch?.[1]?.toUpperCase() ?? '';
  const m = String(mime ?? '').toLowerCase();
  const ext =
    rawExt ||
    (m === 'application/pdf'
      ? 'PDF'
      : m.includes('zip')
        ? 'ZIP'
        : m.includes('svg')
          ? 'SVG'
          : m.includes('spreadsheet') || m.includes('excel')
            ? 'XLSX'
            : m.includes('word')
              ? 'DOCX'
              : m.startsWith('image/')
                ? 'IMG'
                : m.startsWith('video/')
                  ? 'VID'
                  : m.startsWith('audio/')
                    ? 'AUD'
                    : 'FILE');

  if (ext === 'ZIP' || ext === 'RAR' || ext === '7Z' || ext === 'TAR' || ext === 'GZ') {
    return {
      ext,
      label: ext,
      boxClass: 'border-[#52525b]/70 bg-[#27272a] text-[#fafafa]',
      tagClass: 'bg-[#3f3f46] text-[#e4e4e7]',
    };
  }
  if (ext === 'CDR') {
    return {
      ext,
      label: 'CorelDRAW',
      boxClass: 'border-[#1d783c]/80 bg-[#14361d] text-[#6bd586]',
      tagClass: 'bg-[#1d783c] text-[#fafafa]',
    };
  }
  if (ext === 'PSD' || ext === 'PSB') {
    return {
      ext,
      label: 'Photoshop',
      boxClass: 'border-[#2c47c8]/80 bg-[#021945] text-[#93c5fd]',
      tagClass: 'bg-[#2c47c8] text-[#fafafa]',
    };
  }
  if (ext === 'AI' || ext === 'EPS') {
    return {
      ext,
      label: 'Illustrator',
      boxClass: 'border-[#ac8833]/80 bg-[#4b4025] text-[#f2cf76]',
      tagClass: 'bg-[#ac8833] text-[#161616]',
    };
  }
  if (ext === 'PDF') {
    return {
      ext,
      label: 'PDF',
      boxClass: 'border-[#97252b]/80 bg-[#461516] text-[#f17471]',
      tagClass: 'bg-[#97252b] text-[#fafafa]',
    };
  }
  if (ext === 'XLSX' || ext === 'XLS' || ext === 'CSV') {
    return {
      ext,
      label: ext,
      boxClass: 'border-[#1d783c]/80 bg-[#14361d] text-[#6bd586]',
      tagClass: 'bg-[#1d783c] text-[#fafafa]',
    };
  }
  if (ext === 'DOCX' || ext === 'DOC' || ext === 'TXT' || ext === 'RTF') {
    return {
      ext,
      label: ext,
      boxClass: 'border-[#2c47c8]/75 bg-[#021945] text-[#a2bcff]',
      tagClass: 'bg-[#2c47c8] text-[#fafafa]',
    };
  }
  if (ext === 'SVG' || ext === 'PNG' || ext === 'JPG' || ext === 'JPEG' || ext === 'WEBP') {
    return {
      ext,
      label: ext,
      boxClass: 'border-[#0f766e]/80 bg-[#042f2e] text-[#5eead4]',
      tagClass: 'bg-[#0f766e] text-[#fafafa]',
    };
  }
  return {
    ext: ext.slice(0, 4),
    label: fileKindLabel(mime ?? ''),
    boxClass: 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]',
    tagClass: 'bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]',
  };
}

const SENDER_NAME_COLORS = [
  'text-[#c4b5fd]',
  'text-[#93c5fd]',
  'text-[#86efac]',
  'text-[#fcd34d]',
  'text-[#fda4af]',
  'text-[#67e8f9]',
] as const;

export function senderNameColorClass(seed: string): string {
  const s = String(seed ?? '');
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return SENDER_NAME_COLORS[hash % SENDER_NAME_COLORS.length];
}

/**
 * Deteksi apakah lampiran merupakan stiker WhatsApp (`image/webp` dari GoWA
 * atau file bernama `stiker-*` / `sticker-*`, maupun stiker suara).
 */
export function isStickerAttachment(
  attachment: {
    code?: string | null;
    name?: string | null;
    mime?: string | null;
    is_sound_sticker?: boolean;
    sticker_audio_url?: string;
  } | null | undefined,
): boolean {
  if (!attachment) return false;
  if (attachment.is_sound_sticker || attachment.sticker_audio_url) return true;
  const mime = String(attachment.mime ?? '').toLowerCase();
  if (mime !== 'image/webp') return false;
  const code = String(attachment.code ?? '').toLowerCase();
  const name = String(attachment.name ?? '').toLowerCase();
  if (code.startsWith('wamedia-')) return true;
  return /^(stiker|sticker)/.test(name) || /stiker[-_ ]?suara|audio[-_ ]?sticker|sound[-_ ]?sticker/.test(name);
}

/**
 * Deteksi apakah stiker memiliki metadata/indikator Stiker Suara WhatsApp.
 */
export function isSoundStickerAttachment(
  attachment: {
    name?: string | null;
    is_sound_sticker?: boolean;
    sticker_audio_url?: string;
  } | null | undefined,
): boolean {
  if (!attachment) return false;
  if (attachment.is_sound_sticker || attachment.sticker_audio_url) return true;
  const name = String(attachment.name ?? '').toLowerCase();
  return /stiker[-_ ]?suara|audio[-_ ]?sticker|sound[-_ ]?sticker/.test(name);
}

export function messageClock(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date
    .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })
    .replace('.', ':');
}

export function messageMatchesQuery(message: ChatMessage, query: string): boolean {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  const haystack = normalizeSearchText(
    [
      message.body,
      message.sender_name,
      message.attachment?.name ?? '',
    ].join(' '),
  );
  return haystack.includes(needle);
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/** Pecah teks menjadi segmen cocok/tidak cocok untuk penyorotan pencarian. */
export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const source = String(text ?? '');
  const needle = String(query ?? '');
  if (!source) return [];
  if (!needle.trim()) return [{ text: source, match: false }];
  const lowerSource = source.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    const found = lowerSource.indexOf(lowerNeedle, cursor);
    if (found < 0) {
      segments.push({ text: source.slice(cursor), match: false });
      break;
    }
    if (found > cursor) segments.push({ text: source.slice(cursor, found), match: false });
    segments.push({ text: source.slice(found, found + needle.length), match: true });
    cursor = found + needle.length;
  }
  return segments;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ChatDraft {
  body: string;
  updatedAt: number;
}

export type ChatDraftMap = Record<string, ChatDraft>;

export const CHAT_PREFS_PREFIX = 'intorma-chat-inbox-v1';
export const MAX_CHAT_DRAFTS = 100;
export const MAX_PINNED_CONVERSATIONS = 200;
const DRAFT_BODY_MAX = 4000;

export function chatPrefsScope(mode: ChatMode, customerWa?: string | null): string {
  if (mode === 'admin') return 'admin';
  const wa =
    normalizeWA(customerWa ?? '') || String(customerWa ?? '').replace(/\D/g, '') || 'tamu';
  return `customer-${wa}`;
}

export function pinsStorageKey(scope: string): string {
  return `${CHAT_PREFS_PREFIX}:pins:${scope}`;
}

export function draftsStorageKey(scope: string): string {
  return `${CHAT_PREFS_PREFIX}:drafts:${scope}`;
}

export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function safeGet(storage: StorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage: StorageLike | null, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadPinnedConversationIds(
  storage: StorageLike | null,
  scope: string,
): string[] {
  const raw = safeGet(storage, pinsStorageKey(scope));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const id = item.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      if (ids.length >= MAX_PINNED_CONVERSATIONS) break;
    }
    return ids;
  } catch {
    return [];
  }
}

export function savePinnedConversationIds(
  storage: StorageLike | null,
  scope: string,
  ids: readonly string[],
): boolean {
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const item of ids) {
    const id = String(item ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
    if (clean.length >= MAX_PINNED_CONVERSATIONS) break;
  }
  if (clean.length === 0) {
    try {
      storage?.removeItem(pinsStorageKey(scope));
      return Boolean(storage);
    } catch {
      return false;
    }
  }
  return safeSet(storage, pinsStorageKey(scope), JSON.stringify(clean));
}

export function togglePinnedId(ids: readonly string[], id: string): string[] {
  const set = new Set(ids);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  return [...set].slice(0, MAX_PINNED_CONVERSATIONS);
}

export function loadChatDrafts(storage: StorageLike | null, scope: string): ChatDraftMap {
  const raw = safeGet(storage, draftsStorageKey(scope));
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const entries: Array<[string, ChatDraft]> = [];
    for (const [conversationId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!conversationId || !value || typeof value !== 'object') continue;
      const record = value as { body?: unknown; updatedAt?: unknown };
      if (typeof record.body !== 'string' || !record.body.trim()) continue;
      const updatedAt = Number(record.updatedAt);
      entries.push([
        conversationId,
        { body: record.body.slice(0, DRAFT_BODY_MAX), updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0 },
      ]);
    }
    entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
    const result: ChatDraftMap = {};
    for (const [id, draft] of entries.slice(0, MAX_CHAT_DRAFTS)) result[id] = draft;
    return result;
  } catch {
    return {};
  }
}

export function saveChatDrafts(
  storage: StorageLike | null,
  scope: string,
  drafts: ChatDraftMap,
): boolean {
  const entries = Object.entries(drafts)
    .filter(([id, draft]) => Boolean(id) && Boolean(draft?.body?.trim()))
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .slice(0, MAX_CHAT_DRAFTS);
  if (entries.length === 0) {
    try {
      storage?.removeItem(draftsStorageKey(scope));
      return Boolean(storage);
    } catch {
      return false;
    }
  }
  return safeSet(storage, draftsStorageKey(scope), JSON.stringify(Object.fromEntries(entries)));
}

/** Kembalikan peta draf baru tanpa memutasi masukan; draf kosong dihapus. */
export function withChatDraft(
  drafts: ChatDraftMap,
  conversationId: string,
  body: string,
  now: number = Date.now(),
): ChatDraftMap {
  const rest: ChatDraftMap = { ...drafts };
  const trimmed = String(body ?? '').slice(0, DRAFT_BODY_MAX);
  if (!trimmed.trim()) {
    delete rest[conversationId];
    return rest;
  }
  rest[conversationId] = { body: trimmed, updatedAt: now };
  const entries = Object.entries(rest).sort(
    (a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0),
  );
  return Object.fromEntries(entries.slice(0, MAX_CHAT_DRAFTS));
}

/** Format stempel waktu lokal untuk berkas ekspor: `30/12/2026 20.15.05`. */
export function formatChatExportTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}.${pad(date.getMinutes())}.${pad(date.getSeconds())}`;
}

/** Nama berkas ekspor obrolan yang aman untuk semua sistem berkas. */
export function chatExportFilename(
  conversation: Pick<ChatConversation, 'customer_name' | 'customer_wa' | 'wa_name'>,
  mode: ChatMode,
  now: Date = new Date(),
): string {
  const slug = displayConversationName(conversation, mode)
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40)
    .replace(/-+$/g, '');
  const name = slug || 'obrolan';
  const wa = normalizeWA(conversation.customer_wa).replace(/\D+/g, '') || 'wa';
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `obrolan-intorma-${name}-${wa}-${date}.txt`;
}

export interface ChatExportInput {
  conversation: Pick<ChatConversation, 'customer_name' | 'customer_wa' | 'wa_name'>;
  messages: readonly ChatMessage[];
  mode: ChatMode;
  exportedAt?: Date;
  /** True bila masih ada pesan lebih lama yang tidak ikut diekspor. */
  truncated?: boolean;
}

/** Bangun berkas teks ekspor obrolan (arsip gaya WhatsApp, tanpa HTML mentah). */
export function buildChatExport(input: ChatExportInput): string {
  const { conversation, messages, mode, truncated = false } = input;
  const exportedAt = input.exportedAt ?? new Date();
  const ordered = [...messages].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  const name = displayConversationName(conversation, mode);
  const wa = mode === 'admin' ? normalizeWA(conversation.customer_wa) : '';
  const lines: string[] = [
    'Ekspor obrolan in.torma',
    `Dengan: ${name}${wa ? ` (${formatWaDisplay(conversation.customer_wa)})` : ''}`,
    `Tanggal ekspor: ${formatChatExportTime(exportedAt)}`,
    `Jumlah pesan: ${ordered.length}`,
  ];
  if (truncated) lines.push('Catatan: masih ada pesan lebih lama yang tidak ikut diekspor.');
  lines.push('---');
  if (ordered.length === 0) {
    lines.push('Belum ada pesan.');
    return lines.join('\n');
  }
  for (const message of ordered) {
    const time = formatChatExportTime(message.created_at);
    const sender =
      String(message.sender_name ?? '').trim() ||
      (message.sender === 'studio'
        ? 'Studio in.torma'
        : mode === 'customer'
          ? 'Anda'
          : 'Pelanggan');
    let body = '';
    if (message.deleted_at) {
      body = 'Pesan ini telah dihapus';
    } else {
      body = String(message.body ?? '').trim();
      if (message.attachment) {
        const meta = [
          message.attachment.mime,
          message.attachment.size > 0 ? formatFileSize(message.attachment.size) : '',
        ]
          .filter(Boolean)
          .join(', ');
        const label = `[Lampiran: ${message.attachment.name || 'berkas'}${meta ? ` (${meta})` : ''}]`;
        body = body ? `${body}\n${label}` : label;
      }
      if (!body) body = '(kosong)';
    }
    lines.push(time ? `[${time}] ${sender}: ${body}` : `${sender}: ${body}`);
  }
  return lines.join('\n');
}

export function syncStatusLabel(
  lastSyncedAt: number | null,
  now: number = Date.now(),
  failed: boolean = false,
): string {
  if (failed) return 'Koneksi tersendat · mencoba lagi';
  if (!lastSyncedAt) return 'Menyinkronkan…';
  const diff = Math.max(0, now - lastSyncedAt);
  if (diff < 5000) return 'Tersinkron';
  if (diff < 60_000) return `Tersinkron ${Math.floor(diff / 1000)} dtk lalu`;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `Tersinkron ${minutes} mnt lalu`;
  return 'Tersinkron lama';
}

export interface LinkPreviewMeta {
  url: string;
  hostname: string;
  title: string;
  description: string;
  badge: string;
}

const URL_EXTRACT_RE = /https?:\/\/[^\s<>"'`]+/i;

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (!h || h === 'localhost' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^169\.254\./.test(h) || h === '::1' || h === '[::1]') return true;
  return false;
}

/**
 * Ekstraksi pratinjau tautan aman di sisi klien (nol SSRF, tanpa fetch server).
 * Hanya menerima skema http/https menuju host publik dan membuang tanda baca akhir.
 */
export function extractLinkPreview(text: string): LinkPreviewMeta | null {
  const raw = String(text ?? '');
  const match = URL_EXTRACT_RE.exec(raw);
  if (!match) return null;
  const trimmed = match[0].replace(/[),.;:!?\]}>]+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const hostname = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (isPrivateOrLocalHost(hostname)) return null;

  const pathParts = parsed.pathname.split('/').filter(Boolean);
  const pathText = pathParts.join('/');

  if (hostname === 'github.com' && pathParts.length >= 2) {
    const repo = `${pathParts[0]}/${pathParts[1].replace(/\.git$/i, '')}`;
    return {
      url: parsed.href,
      hostname,
      title: `GitHub — ${repo}`,
      description:
        pathParts.length > 2
          ? `Membuka ${pathText.slice(0, 80)}`
          : 'Repositori kode sumber dan dokumentasi proyek di GitHub.',
      badge: 'GH',
    };
  }
  if (hostname === 'drive.google.com' || hostname === 'docs.google.com') {
    return {
      url: parsed.href,
      hostname,
      title: hostname === 'docs.google.com' ? 'Google Docs / Sheets' : 'Google Drive',
      description: 'Tautan berkas desain atau dokumen eksternal pada Google Workspace.',
      badge: 'GD',
    };
  }
  if (hostname === 'in-torma.vercel.app' || hostname === 'intorma.id') {
    if (pathParts[0] === 'lacak') {
      return {
        url: parsed.href,
        hostname,
        title: `Lacak Pesanan in.torma${pathParts[1] ? ` · ${pathParts[1]}` : ''}`,
        description: 'Pantau progres produksi, bukti bayar, dan jadwal serah terima.',
        badge: 'IN',
      };
    }
    if (pathParts[0] === 'nota') {
      return {
        url: parsed.href,
        hostname,
        title: `Nota Digital in.torma${pathParts[1] ? ` · ${pathParts[1]}` : ''}`,
        description: 'Ringkasan tagihan resmi dan status pembayaran pesanan.',
        badge: 'IN',
      };
    }
    return {
      url: parsed.href,
      hostname,
      title: 'in.torma Studio',
      description: 'Pemesanan percetakan, kalkulator estimasi, dan pelacakan pesanan.',
      badge: 'IN',
    };
  }
  if (hostname === 'youtube.com' || hostname === 'youtu.be' || hostname === 'm.youtube.com') {
    return {
      url: parsed.href,
      hostname: 'youtube.com',
      title: 'Video YouTube',
      description: 'Buka tautan video pada tab baru.',
      badge: 'YT',
    };
  }
  if (hostname === 'instagram.com') {
    return {
      url: parsed.href,
      hostname,
      title: pathParts[0] ? `Instagram · @${pathParts[0]}` : 'Instagram',
      description: 'Tautan profil atau postingan Instagram.',
      badge: 'IG',
    };
  }
  if (hostname === 'maps.google.com' || hostname === 'maps.app.goo.gl') {
    return {
      url: parsed.href,
      hostname,
      title: 'Google Maps',
      description: 'Tautan lokasi pengiriman atau titik temu.',
      badge: 'MP',
    };
  }
  if (hostname === 'figma.com' || hostname === 'canva.com') {
    return {
      url: parsed.href,
      hostname,
      title: hostname === 'figma.com' ? 'Desain Figma' : 'Desain Canva',
      description: 'Tautan pratinjau file desain pelanggan.',
      badge: hostname === 'figma.com' ? 'FG' : 'CV',
    };
  }

  return {
    url: parsed.href,
    hostname,
    title: hostname,
    description: pathText ? `/${pathText.slice(0, 76)}` : parsed.href.slice(0, 76),
    badge: hostname.slice(0, 2).toUpperCase(),
  };
}

export type PreviewMediaKind =
  | 'photo'
  | 'video'
  | 'doc'
  | 'audio'
  | 'sticker'
  | 'view_once'
  | 'album'
  | 'text';

export type ViewOnceKind = 'image' | 'video' | 'audio' | 'media';

export interface ParsedViewOnce {
  kind: ViewOnceKind;
  label: string;
  caption: string;
}

const VIEW_ONCE_PREFIX_RE = /^\[(Foto|Video|Pesan suara|Media) sekali lihat\](?:\r?\n([\s\S]*))?$/i;

export function isViewOnceAttachment(
  attachment: { name?: string | null } | null | undefined,
): boolean {
  const name = String(attachment?.name ?? '').toLowerCase();
  return name.includes('sekali-lihat') || name.includes('sekali_lihat') || name.includes('view-once') || name.includes('view_once');
}

export function parseViewOnceMarker(
  body: string,
  attachment?: { name?: string | null; mime?: string | null } | null,
): ParsedViewOnce | null {
  const trimmed = String(body ?? '').trim();
  const match = VIEW_ONCE_PREFIX_RE.exec(trimmed);
  if (match) {
    const token = match[1].toLowerCase();
    const kind: ViewOnceKind = token === 'foto'
      ? 'image'
      : token === 'video'
        ? 'video'
        : token === 'pesan suara'
          ? 'audio'
          : 'media';
    const label =
      kind === 'image'
        ? 'Foto sekali lihat'
        : kind === 'video'
          ? 'Video sekali lihat'
          : kind === 'audio'
            ? 'Pesan suara sekali lihat'
            : 'Media sekali lihat';
    return { kind, label, caption: String(match[2] ?? '').trim() };
  }
  if (isViewOnceAttachment(attachment)) {
    const mime = String(attachment?.mime ?? '').toLowerCase();
    const name = String(attachment?.name ?? '').toLowerCase();
    const kind: ViewOnceKind = mime.startsWith('video/') || name.includes('video')
      ? 'video'
      : mime.startsWith('audio/') || name.includes('suara') || name.includes('audio')
        ? 'audio'
        : mime.startsWith('image/') || name.includes('foto') || name.includes('image') || name.includes('gambar')
          ? 'image'
          : 'media';
    const label =
      kind === 'image'
        ? 'Foto sekali lihat'
        : kind === 'video'
          ? 'Video sekali lihat'
          : kind === 'audio'
            ? 'Pesan suara sekali lihat'
            : 'Media sekali lihat';
    return { kind, label, caption: trimmed };
  }
  return null;
}

export interface ConversationMediaPreview {
  kind: PreviewMediaKind;
  text: string;
}

/**
 * Format label waktu baris daftar percakapan ala WhatsApp Web:
 * - Hari ini: `09:27`
 * - Kemarin: `Kemarin`
 * - Lebih lama: `21/12/2026`
 */
export function conversationTimeLabel(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const today = dayKey(now.toISOString());
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  const target = dayKey(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (target === today) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  if (target === dayKey(yesterdayDate.toISOString())) {
    return 'Kemarin';
  }
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** Format ringkasan album media beruntun (`24 foto, 1 video`). */
export function formatMediaCountSummary(photos: number, videos: number): string {
  const parts: string[] = [];
  if (photos > 0) parts.push(`${photos} foto`);
  if (videos > 0) parts.push(`${videos} video`);
  return parts.join(', ');
}

/** Hitung jumlah foto/video beruntun di ujung daftar pesan aktif. */
export function summarizeTrailingMedia(
  messages: readonly Pick<ChatMessage, 'attachment' | 'deleted_at'>[],
): { photos: number; videos: number } {
  let photos = 0;
  let videos = 0;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.deleted_at) continue;
    const att = m.attachment;
    if (!att) break;
    if (isStickerAttachment(att)) break;
    const mime = String(att.mime ?? '').toLowerCase();
    const name = String(att.name ?? '').toLowerCase();
    if (mime.startsWith('image/') || /\.(jpe?g|png|gif|bmp|heic|avif)$/i.test(name)) {
      photos += 1;
    } else if (mime.startsWith('video/') || /\.(mp4|mov|webm|mkv|3gp)$/i.test(name)) {
      videos += 1;
    } else {
      break;
    }
  }
  return { photos, videos };
}

/**
 * Ubah `last_message` mentah (termasuk placeholder `[Gambar WhatsApp]` atau
 * `Lampiran: file.jpg`) menjadi ikon jenis media + label rapi gaya WhatsApp Web.
 */
export function conversationMediaPreview(
  conversation: Pick<
    ChatConversation,
    'last_message' | 'recent_media_photos' | 'recent_media_videos'
  >,
): ConversationMediaPreview {
  const photos = Math.max(0, Math.trunc(conversation.recent_media_photos ?? 0));
  const videos = Math.max(0, Math.trunc(conversation.recent_media_videos ?? 0));
  if (photos + videos >= 2) {
    return {
      kind: 'album',
      text: formatMediaCountSummary(photos, videos),
    };
  }
  const raw = parseForwardedMarker(String(conversation.last_message ?? '')).body.trim();
  if (!raw) return { kind: 'text', text: 'Belum ada pesan' };
  const lower = raw.toLowerCase();

  const viewOnceParsed = parseViewOnceMarker(raw);
  if (viewOnceParsed) {
    return { kind: 'view_once', text: viewOnceParsed.label };
  }
  if (lower === '[gambar whatsapp]' || lower.startsWith('[gambar whatsapp:')) {
    return { kind: 'photo', text: 'Foto' };
  }
  if (lower === '[video whatsapp]' || lower.startsWith('[video whatsapp:')) {
    return { kind: 'video', text: 'Video' };
  }
  if (lower === '[pesan suara whatsapp]' || lower.startsWith('[pesan suara whatsapp:')) {
    return { kind: 'audio', text: 'Pesan suara' };
  }
  if (lower === '[stiker suara whatsapp]') {
    return { kind: 'sticker', text: 'Stiker suara' };
  }
  if (lower === '[stiker whatsapp]') {
    return { kind: 'sticker', text: 'Stiker' };
  }
  if (lower === '[dokumen whatsapp]' || lower.startsWith('[dokumen whatsapp:')) {
    return { kind: 'doc', text: 'Dokumen' };
  }
  if (lower.startsWith('lampiran:')) {
    const fileName = raw.slice('lampiran:'.length).trim();
    const fl = fileName.toLowerCase();
    if (/\.(jpe?g|png|gif|bmp|heic|avif)$/i.test(fl)) return { kind: 'photo', text: 'Foto' };
    if (/\.(mp4|mov|webm|mkv|3gp)$/i.test(fl)) return { kind: 'video', text: 'Video' };
    if (/\.(mp3|ogg|opus|wav|m4a|aac)$/i.test(fl)) return { kind: 'audio', text: 'Pesan suara' };
    if (/\.webp$/i.test(fl)) return { kind: 'sticker', text: 'Stiker' };
    return { kind: 'doc', text: fileName || 'Dokumen' };
  }

  return { kind: 'text', text: conversationPreview(conversation) };
}

/**
 * Prefiks nama pengirim pada baris daftar percakapan:
 * - Pesan sendiri -> `Anda: `
 * - Staf lain -> `<nama staf>: ` (mis. `teknik graphia adm: ok`)
 */
export function conversationSenderPrefix(
  conversation: Pick<ChatConversation, 'last_sender' | 'last_sender_name' | 'last_message'>,
  mode: ChatMode,
  currentActor?: string,
): string {
  if (!conversation.last_message) return '';
  if (mode === 'customer') {
    return conversation.last_sender === 'customer' ? 'Anda: ' : '';
  }
  if (conversation.last_sender !== 'studio') return '';
  const rawName = String(conversation.last_sender_name ?? '').trim();
  const cleanName = rawName.replace(/^Studio\s*[·•-]\s*/i, '').trim();
  const actor = String(currentActor ?? '').trim().toLowerCase();
  if (!cleanName || /^studio(\s+in\.torma)?$/i.test(cleanName)) return 'Anda: ';
  if (actor && cleanName.toLowerCase() === actor) return 'Anda: ';
  return `${cleanName}: `;
}

const LABEL_COLOR_PALETTE: ReadonlyArray<{ dot: string; badge: string }> = [
  { dot: 'bg-[#a855f7]', badge: 'border-[#a855f7]/35 bg-[#3b1d5a]/45 text-[#d8b4fe]' },
  { dot: 'bg-[#3b82f6]', badge: 'border-[#3b82f6]/35 bg-[#021945]/60 text-[#93c5fd]' },
  { dot: 'bg-[#22c55e]', badge: 'border-[#1d783c]/60 bg-[#14361d]/60 text-[#6bd586]' },
  { dot: 'bg-[#eab308]', badge: 'border-[#ac8833]/60 bg-[#4b4025]/55 text-[#f2cf76]' },
  { dot: 'bg-[#ef4444]', badge: 'border-[#97252b]/60 bg-[#461516]/60 text-[#f17471]' },
  { dot: 'bg-[#14b8a6]', badge: 'border-[#0f766e]/60 bg-[#042f2e]/60 text-[#5eead4]' },
];

export function chatLabelColorMeta(label: string): { dot: string; badge: string } {
  const key = String(label ?? '').trim().toLowerCase();
  if (key === 'order baru') return LABEL_COLOR_PALETTE[1];
  if (key === 'desain') return LABEL_COLOR_PALETTE[0];
  if (key === 'menunggu bayar') return LABEL_COLOR_PALETTE[3];
  if (key === 'lunas' || key === 'selesai') return LABEL_COLOR_PALETTE[2];
  if (key === 'vip') return LABEL_COLOR_PALETTE[4];
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return LABEL_COLOR_PALETTE[hash % LABEL_COLOR_PALETTE.length];
}

export type ChatThemeId = 'obsidian' | 'plum' | 'indigo' | 'emerald' | 'slate';

export interface ChatThemeMeta {
  id: ChatThemeId;
  label: string;
  swatch: string;
  bubbleClass: string;
  previewClass: string;
}

export const CHAT_THEMES: ReadonlyArray<ChatThemeMeta> = [
  {
    id: 'obsidian',
    label: 'Obsidian',
    swatch: '#1c2b4a',
    bubbleClass: 'border-[#304b82]/60 bg-[#17233b]',
    previewClass: 'border-[#304b82]/45 bg-[#0f1729] hover:border-[var(--v2-border-focus)]/60',
  },
  {
    id: 'plum',
    label: 'Ungu WA',
    swatch: '#4a307a',
    bubbleClass: 'border-[#7c3aed]/50 bg-[#2a1d47]',
    previewClass: 'border-[#7c3aed]/45 bg-[#1b1230] hover:border-[#a78bfa]/70',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: '#2d3f94',
    bubbleClass: 'border-[#3b5cf6]/50 bg-[#172047]',
    previewClass: 'border-[#3b5cf6]/45 bg-[#0f1632] hover:border-[#7698fd]/70',
  },
  {
    id: 'emerald',
    label: 'Zamrud',
    swatch: '#18543e',
    bubbleClass: 'border-[#1d783c]/60 bg-[#102a21]',
    previewClass: 'border-[#1d783c]/50 bg-[#0a1c16] hover:border-[#6bd586]/65',
  },
  {
    id: 'slate',
    label: 'Grafit',
    swatch: '#303642',
    bubbleClass: 'border-[var(--v2-border-strong)] bg-[#20242c]',
    previewClass: 'border-[var(--v2-border-base)] bg-[#14171c] hover:border-[var(--v2-border-strong)]',
  },
];

export function resolveChatTheme(id: string | undefined | null): ChatThemeMeta {
  return CHAT_THEMES.find((t) => t.id === id) ?? CHAT_THEMES[0];
}

export function chatThemesStorageKey(scope: string): string {
  return `intorma:chat-themes:${scope}`;
}

export function chatNotesStorageKey(scope: string): string {
  return `intorma:chat-notes:${scope}`;
}

export function loadChatThemes(
  storage: StorageLike | null,
  scope: string,
): Record<string, ChatThemeId> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(chatThemesStorageKey(scope));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const valid = new Set(CHAT_THEMES.map((t) => t.id));
    const out: Record<string, ChatThemeId> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && valid.has(v as ChatThemeId)) out[k] = v as ChatThemeId;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveChatThemes(
  storage: StorageLike | null,
  scope: string,
  themes: Record<string, ChatThemeId>,
): void {
  if (!storage) return;
  try {
    storage.setItem(chatThemesStorageKey(scope), JSON.stringify(themes));
  } catch {
    // Abaikan kuota storage penuh.
  }
}

export function loadChatNotes(
  storage: StorageLike | null,
  scope: string,
): Record<string, string> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(chatNotesStorageKey(scope));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) out[k] = v.slice(0, 600);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveChatNotes(
  storage: StorageLike | null,
  scope: string,
  notes: Record<string, string>,
): void {
  if (!storage) return;
  try {
    storage.setItem(chatNotesStorageKey(scope), JSON.stringify(notes));
  } catch {
    // Abaikan kuota storage penuh.
  }
}

export type DayDisplayEntry<T extends ChatMessage = ChatMessage> =
  | { kind: 'single'; item: TimelineMessage<T> }
  | { kind: 'album'; key: string; sender: ChatSender; items: TimelineMessage<T>[] };

export function isAlbumEligibleMessage(
  message: Pick<ChatMessage, 'attachment' | 'deleted_at' | 'body' | 'id'>,
): boolean {
  if (message.deleted_at || message.id.startsWith('local-')) return false;
  if (String(message.body ?? '').trim()) return false;
  const att = message.attachment;
  if (!att || !att.url || isStickerAttachment(att)) return false;
  const mime = String(att.mime ?? '').toLowerCase();
  return mime.startsWith('image/') || mime.startsWith('video/');
}

/**
 * Kelompokkan >= 4 pesan foto/video tanpa teks dari pengirim yang sama
 * (selisih <= 2 menit) menjadi satu grid album 2×2 gaya WhatsApp Web.
 * Tidak menggabungkan melintasi batas `breakBeforeId` (mis. pemisah belum dibaca).
 */
export function groupTimelineAlbums<T extends ChatMessage>(
  items: readonly TimelineMessage<T>[],
  options: { maxGapMs?: number; minCount?: number; breakBeforeId?: string | null } = {},
): DayDisplayEntry<T>[] {
  const maxGapMs = options.maxGapMs ?? 2 * 60_000;
  const minCount = options.minCount ?? 4;
  const breakBeforeId = options.breakBeforeId ?? null;
  const out: DayDisplayEntry<T>[] = [];
  let i = 0;

  while (i < items.length) {
    const start = items[i];
    if (!isAlbumEligibleMessage(start.message)) {
      out.push({ kind: 'single', item: start });
      i += 1;
      continue;
    }

    const run: TimelineMessage<T>[] = [start];
    let prevMs = new Date(start.message.created_at).getTime();
    let j = i + 1;

    while (j < items.length) {
      const next = items[j];
      if (breakBeforeId && next.message.id === breakBeforeId) break;
      if (next.message.sender !== start.message.sender) break;
      if (!isAlbumEligibleMessage(next.message)) break;
      const nextMs = new Date(next.message.created_at).getTime();
      if (!Number.isNaN(prevMs) && !Number.isNaN(nextMs) && Math.abs(nextMs - prevMs) > maxGapMs) {
        break;
      }
      run.push(next);
      prevMs = nextMs;
      j += 1;
    }

    if (run.length >= minCount) {
      out.push({
        kind: 'album',
        key: `album-${start.message.id}`,
        sender: start.message.sender,
        items: run,
      });
      i = j;
    } else {
      for (const entry of run) out.push({ kind: 'single', item: entry });
      i = j;
    }
  }
  return out;
}

/** Label asal negara singkat berdasarkan kode nomor WA untuk kartu intro kontak. */
export function waCountryHint(wa: string | null | undefined): string {
  const digits = String(wa ?? '').replace(/\D+/g, '');
  if (!digits || digits.length < 7) return '';
  if (digits.startsWith('62') || digits.startsWith('08')) return 'Nomor Indonesia';
  if (digits.startsWith('65')) return 'Nomor Singapura';
  if (digits.startsWith('60')) return 'Nomor Malaysia';
  if (digits.startsWith('1')) return 'Nomor AS / Kanada';
  return 'Nomor internasional';
}




