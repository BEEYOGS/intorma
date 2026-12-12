import { sql } from "@/lib/db";
import {
  MESSAGE_PAGE_SIZE,
  TYPING_TTL_MS,
  chronological,
  directConversationKey,
  isPositiveId,
  isOnline,
  isTypingActive,
  participantLabel,
  type ParticipantKey,
  type ParticipantKind,
} from "@/lib/chat";

/**
 * Akses data chat. Setiap pernyataan yang menyentuh percakapan wajib memuat
 * keanggotaan pelaku di dalam klausa `where`, sehingga otorisasi tidak bisa
 * dilewati lewat parameter dari klien.
 */

export type ConversationSummary = {
  id: number;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastMessageFromMe: boolean;
  otherKind: ParticipantKind;
  otherId: number;
  otherName: string;
  unread: number;
  muted: boolean;
  online: boolean;
  typing: boolean;
};

export type ChatMessage = {
  id: number;
  conversationId: number;
  senderKind: ParticipantKind;
  senderId: number;
  body: string;
  createdAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  clientRequestId: string | null;
};

export function toIso(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function toKind(value: unknown): ParticipantKind {
  return value === "admin" ? "admin" : "customer";
}

function toMessage(row: Record<string, unknown>): ChatMessage {
  return {
    id: Number(row.id),
    conversationId: Number(row.conversation_id),
    senderKind: toKind(row.sender_kind),
    senderId: Number(row.sender_id),
    body: String(row.body ?? ""),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    deliveredAt: toIso(row.delivered_at),
    readAt: toIso(row.read_at),
    clientRequestId: row.client_request_id ? String(row.client_request_id) : null,
  };
}

const MESSAGE_COLUMNS =
  "m.id, m.conversation_id, m.sender_kind, m.sender_id, m.body, m.created_at, " +
  "m.delivered_at, m.read_at, m.client_request_id";

// Cast eksplisit wajib: kolom id bertipe bigint dan kind text, sehingga tanpa
// cast Postgres menebak tipe parameter secara berbeda di tiap posisi dan
// permintaan gagal dengan "bigint versus text".
const MEMBERSHIP =
  "exists (select 1 from conversation_participants cp where cp.conversation_id = $1::bigint " +
  "and cp.participant_kind::text = $2::text and cp.participant_id = $3::bigint)";

/**
 * Cek sekali apakah tabel chat sudah ada, agar halaman tidak 500 ketika kode
 * sudah terpasang tetapi migrasi belum dijalankan.
 */
export async function chatTablesReady(): Promise<boolean> {
  try {
    await sql.query("select 1 from conversations limit 0", []);
    return true;
  } catch {
    return false;
  }
}

/** Daftar percakapan pelaku, terurut aktivitas terakhir, dengan unread terhitung. */
export async function listConversations(actor: ParticipantKey): Promise<ConversationSummary[]> {
  if (!isPositiveId(actor.id)) return [];
  const rows = (await sql.query(
    `with mine as (
       select cp.conversation_id, cp.last_read_at, cp.muted_until
         from conversation_participants cp
        where cp.participant_kind = $1 and cp.participant_id = $2
     ),
     counts as (
       select m.conversation_id, count(*)::int as total, max(m.id) as last_id
         from messages m
        where m.conversation_id in (select conversation_id from mine)
        group by m.conversation_id
     ),
     last as (
       select m.id, m.conversation_id, m.sender_kind, m.sender_id, m.body
         from messages m join counts c on c.last_id = m.id
     )
     select c.id as conversation_id,
            c.last_message_at,
            coalesce(last.body, '') as last_body,
            coalesce(last.sender_kind, '') as last_sender_kind,
            coalesce(last.sender_id, 0) as last_sender_id,
            selected.unread,
            mine.muted_until,
            other.kind as other_kind,
            other.participant_id as other_id,
            other.display_name as other_name,
            other.last_seen_at as other_last_seen,
            other.typing_until as other_typing
       from conversations c
       join mine on mine.conversation_id = c.id
       left join last on last.conversation_id = c.id
       left join lateral (
         select cp.participant_kind as kind, cp.participant_id, cp.display_name,
                cp.last_seen_at, cp.typing_until
           from conversation_participants cp
          where cp.conversation_id = c.id
            and not (cp.participant_kind = $1 and cp.participant_id = $2)
          order by cp.joined_at
          limit 1
       ) other on true
       cross join lateral (
         select count(*)::int as unread
           from messages m2
          where m2.conversation_id = c.id
            and (mine.last_read_at is null or m2.created_at > mine.last_read_at)
            and not (m2.sender_kind = $1 and m2.sender_id = $2)
       ) selected
      order by c.last_message_at desc nulls last, c.id desc
      limit 100`,
    [actor.kind, actor.id],
  )) as Array<Record<string, unknown>>;

  const now = new Date();
  return rows.map((row) => {
    const otherKind = toKind(row.other_kind);
    const lastKind = toKind(row.last_sender_kind);
    const mutedUntil = toIso(row.muted_until);
    const lastSeen = toIso(row.other_last_seen);
    return {
      id: Number(row.conversation_id),
      lastMessageAt: toIso(row.last_message_at),
      lastMessagePreview: String(row.last_body ?? ""),
      lastMessageFromMe: lastKind === actor.kind && Number(row.last_sender_id) === actor.id,
      otherKind,
      otherId: Number(row.other_id ?? 0),
      otherName: participantLabel(row.other_name, otherKind),
      unread: Math.max(0, Number(row.unread ?? 0)),
      muted: Boolean(mutedUntil) && new Date(String(mutedUntil)).getTime() > now.getTime(),
      online: Boolean(lastSeen) && now.getTime() - new Date(String(lastSeen)).getTime() <= 60_000,
      typing: isTypingActive({ typingUntil: (row.other_typing ?? null) as string | null }, now),
    };
  });
}

export async function isMember(conversationId: number, actor: ParticipantKey): Promise<boolean> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return false;
  const rows = (await sql.query(
    `select 1 from conversation_participants
      where conversation_id = $1::bigint and participant_kind::text = $2::text
        and participant_id = $3::bigint`,
    [conversationId, actor.kind, actor.id],
  )) as unknown[];
  return rows.length > 0;
}

export async function insertMessage(params: {
  conversationId: number;
  actor: ParticipantKey;
  body: string;
  clientRequestId: string | null;
}): Promise<{ ok: true; message: ChatMessage; duplicate: boolean } | { ok: false; reason: "not_member" | "invalid" }> {
  const { conversationId, actor, body, clientRequestId } = params;
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id) || !body) {
    return { ok: false, reason: "invalid" };
  }

  if (clientRequestId) {
    const existing = (await sql.query(
      `select ${MESSAGE_COLUMNS} from messages m
        where m.conversation_id = $1 and m.sender_kind = $2 and m.sender_id = $3
          and m.client_request_id = $4`,
      [conversationId, actor.kind, actor.id, clientRequestId],
    )) as Array<Record<string, unknown>>;
    if (existing[0] && (await isMember(conversationId, actor))) {
      return { ok: true, duplicate: true, message: toMessage(existing[0]) };
    }
  }

  const rows = (await sql.query(
    `with member as (
       select 1 where ${MEMBERSHIP}
     ),
     inserted as (
       insert into messages (conversation_id, sender_kind, sender_id, body, client_request_id)
       select $1::bigint, $2::text, $3::bigint, $4::text, $5::uuid where exists (select 1 from member)
       returning *
     ),
     touched as (
       update conversations set last_message_at = now()
        where id = $1 and exists (select 1 from inserted)
     )
     -- Baris harus dibaca dari CTE: statement yang sama tidak melihat baris
     -- yang baru di-insert-nya sendiri (snapshot per statement).
     select id, conversation_id, sender_kind, sender_id, body, created_at,
            delivered_at, read_at, client_request_id
       from inserted`,
    [conversationId, actor.kind, actor.id, body, clientRequestId],
  )) as Array<Record<string, unknown>>;

  if (!rows[0]) return { ok: false, reason: "not_member" };
  return { ok: true, duplicate: false, message: toMessage(rows[0]) };
}

export type MessagePage = {
  messages: ChatMessage[];
  /** Masih ada pesan lebih lama di atas halaman ini. */
  hasMore: boolean;
  /** Kursor untuk meminta halaman berikutnya ke atas (id pesan tertua). */
  nextCursor: number | null;
};

export async function loadMessages(
  conversationId: number,
  actor: ParticipantKey,
  options: { afterId?: number; beforeId?: number; limit?: number } = {},
): Promise<ChatMessage[]> {
  const page = await loadMessagePage(conversationId, actor, options);
  return page.messages;
}

/**
 * Riwayat pesan dengan kursor dua arah. `beforeId` memuat halaman lebih lama
 * (gulir ke atas); `afterId` memuat pesan baru. Keanggotaan pelaku selalu ikut
 * di klausa `where`, jadi id dari klien tidak pernah menjadi bukti akses.
 */
export async function loadMessagePage(
  conversationId: number,
  actor: ParticipantKey,
  options: { afterId?: number; beforeId?: number; limit?: number } = {},
): Promise<MessagePage> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) {
    return { messages: [], hasMore: false, nextCursor: null };
  }
  const limit = Math.min(200, Math.max(1, options.limit ?? MESSAGE_PAGE_SIZE));
  const afterId = isPositiveId(options.afterId) ? options.afterId : 0;
  const beforeId = isPositiveId(options.beforeId) ? options.beforeId : 0;
  const rows = (await sql.query(
    `select ${MESSAGE_COLUMNS} from messages m
      where m.conversation_id = $1 and m.id > $4 and ($6::bigint = 0 or m.id < $6::bigint)
        and ${MEMBERSHIP}
      order by m.id desc limit $5`,
    // +1 baris: cukup untuk mengetahui apakah masih ada halaman lebih lama,
    // tanpa count(*) terpisah yang memindai seluruh percakapan.
    [conversationId, actor.kind, actor.id, afterId, limit + 1, beforeId],
  )) as Array<Record<string, unknown>>;

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).map(toMessage);
  const messages = chronological(page);
  return {
    messages,
    hasMore,
    nextCursor: hasMore && messages.length ? messages[0].id : null,
  };
}

/** Tanda terima dibaca hanya untuk pesan lawan bicara. */
export async function markConversationRead(
  conversationId: number,
  actor: ParticipantKey,
): Promise<number> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return 0;
  const rows = (await sql.query(
    `with member as (
       select 1 where ${MEMBERSHIP}
     ),
     touched as (
       update messages m set read_at = now(), delivered_at = coalesce(m.delivered_at, now())
        where m.conversation_id = $1 and m.id in (
              select m2.id from messages m2
               where m2.conversation_id = $1 and m2.read_at is null
                 and not (m2.sender_kind = $2 and m2.sender_id = $3)
                 and exists (select 1 from member)
               for update of m2)
       returning m.id
     ),
     seen as (
       update conversation_participants set last_read_at = now(), last_seen_at = now()
        where conversation_id = $1 and participant_kind = $2 and participant_id = $3
          and exists (select 1 from member)
     )
     select count(*)::int as n from touched`,
    [conversationId, actor.kind, actor.id],
  )) as Array<{ n: number | string }>;
  return Number(rows[0]?.n ?? 0);
}

export async function setTyping(conversationId: number, actor: ParticipantKey): Promise<boolean> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return false;
  const rows = (await sql.query(
    `update conversation_participants
        set typing_until = now() + make_interval(secs => $4::int / 1000.0)
      where conversation_id = $1 and participant_kind = $2 and participant_id = $3
      returning 1`,
    [conversationId, actor.kind, actor.id, TYPING_TTL_MS],
  )) as unknown[];
  return rows.length > 0;
}

export async function touchPresence(conversationId: number, actor: ParticipantKey): Promise<void> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return;
  await sql.query(
    `update conversation_participants set last_seen_at = now()
      where conversation_id = $1 and participant_kind = $2 and participant_id = $3`,
    [conversationId, actor.kind, actor.id],
  );
}

export async function setMuted(
  conversationId: number,
  actor: ParticipantKey,
  minutes: number,
): Promise<boolean> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return false;
  const safeMinutes = Math.min(60 * 24 * 365, Math.max(0, Math.trunc(minutes)));
  const rows = (await sql.query(
    `update conversation_participants
        set muted_until = case when $4::int = 0 then null
                               else now() + make_interval(mins => $4::int) end
      where conversation_id = $1 and participant_kind = $2 and participant_id = $3
      returning 1`,
    [conversationId, actor.kind, actor.id, safeMinutes],
  )) as unknown[];
  return rows.length > 0;
}

export async function partnerOf(
  conversationId: number,
  actor: ParticipantKey,
): Promise<ParticipantKey | null> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return null;
  // Keanggotaan pelaku wajib ikut diperiksa: tanpa ini siapa pun yang tahu id
  // percakapan bisa mengetahui identitas lawan bicara.
  const rows = (await sql.query(
    `select participant_kind, participant_id from conversation_participants
      where conversation_id = $1::bigint
        and not (participant_kind::text = $2::text and participant_id = $3::bigint)
        and ${MEMBERSHIP}
      order by joined_at limit 1`,
    [conversationId, actor.kind, actor.id],
  )) as Array<{ participant_kind: ParticipantKind; participant_id: number | string }>;
  const row = rows[0];
  return row ? { kind: toKind(row.participant_kind), id: Number(row.participant_id) } : null;
}

export async function conversationMuted(conversationId: number, actor: ParticipantKey): Promise<boolean> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return false;
  const rows = (await sql.query(
    `select muted_until from conversation_participants
      where conversation_id = $1 and participant_kind = $2 and participant_id = $3`,
    [conversationId, actor.kind, actor.id],
  )) as Array<{ muted_until: unknown }>;
  const until = toIso(rows[0]?.muted_until);
  return Boolean(until) && new Date(String(until)).getTime() > Date.now();
}

export type PartnerPresence = {
  name: string;
  online: boolean;
  typing: boolean;
  lastSeenAt: string | null;
};

/**
 * Presence & mengetik lawan bicara. Ephemeral dan best-effort: hanya dibaca
 * dari kolom yang sudah ada, tidak pernah disimpan sebagai riwayat aktivitas.
 */
export async function partnerPresence(
  conversationId: number,
  actor: ParticipantKey,
  now: Date = new Date(),
): Promise<PartnerPresence | null> {
  if (!isPositiveId(conversationId) || !isPositiveId(actor.id)) return null;
  const rows = (await sql.query(
    `select cp.participant_kind, cp.display_name, cp.last_seen_at, cp.typing_until
       from conversation_participants cp
      where cp.conversation_id = $1::bigint
        and not (cp.participant_kind::text = $2::text and cp.participant_id = $3::bigint)
        and ${MEMBERSHIP}
      order by cp.joined_at limit 1`,
    [conversationId, actor.kind, actor.id],
  )) as Array<Record<string, unknown>>;
  const row = rows[0];
  if (!row) return null;
  const lastSeenAt = toIso(row.last_seen_at);
  return {
    name: participantLabel(row.display_name, toKind(row.participant_kind)),
    online: isOnline(lastSeenAt, now),
    typing: isTypingActive({ typingUntil: (row.typing_until ?? null) as string | null }, now),
    lastSeenAt,
  };
}

/** Admin aktif pertama; dipakai untuk merutekan pelanggan baru. */
export async function defaultAdmin(): Promise<number | null> {
  const rows = (await sql.query(
    `select id from admin_accounts where active = true
      order by case role when 'owner' then 0 when 'admin' then 1 when 'cs' then 2 else 3 end, id limit 1`,
    [],
  )) as Array<{ id: number | string }>;
  return rows[0] ? Number(rows[0].id) : null;
}

export async function customerName(id: number): Promise<string> {
  const rows = (await sql.query(`select name from customers where id = $1`, [id])) as Array<{ name: string }>;
  return participantLabel(rows[0]?.name, "customer");
}

export async function adminName(id: number): Promise<string> {
  const rows = (await sql.query(`select label, username from admin_accounts where id = $1`, [id])) as Array<{
    label: string | null;
    username: string | null;
  }>;
  return participantLabel(rows[0]?.label || rows[0]?.username, "admin");
}

/**
 * Percakapan langsung idempoten antara pelanggan dan admin. Kunci kanonik dan
 * unique index mencegah percakapan ganda saat dua permintaan bersamaan.
 */
export async function ensureDirectConversation(customerId: number, adminId: number): Promise<number | null> {
  const key = directConversationKey(customerId, adminId);
  if (!key) return null;
  const rows = (await sql.query(
    `select id from conversations where direct_key = $1`,
    [key],
  )) as Array<{ id: number | string }>;
  let id = rows[0] ? Number(rows[0].id) : 0;

  if (!isPositiveId(id)) {
    const created = (await sql.query(
      `insert into conversations (kind, direct_key) values ('direct', $1)
       on conflict (direct_key) where direct_key is not null do nothing
       returning id`,
      [key],
    )) as Array<{ id: number | string }>;
    id = created[0] ? Number(created[0].id) : 0;
    if (!isPositiveId(id)) {
      const again = (await sql.query(`select id from conversations where direct_key = $1`, [key])) as Array<{ id: number | string }>;
      id = again[0] ? Number(again[0].id) : 0;
    }
  }
  if (!isPositiveId(id)) return null;

  await sql.query(
    `insert into conversation_participants (conversation_id, participant_kind, participant_id, display_name)
     select $1, v.kind, v.id, v.name
       from (values ('customer', $2::int, $3::text), ('admin', $4::int, $5::text)) as v(kind, id, name)
     on conflict (conversation_id, participant_kind, participant_id) do nothing`,
    [id, customerId, await customerName(customerId), adminId, await adminName(adminId)],
  );
  return id;
}

export async function unreadTotal(actor: ParticipantKey): Promise<number> {
  const rows = (await sql.query(
    `select count(*)::int as n
       from conversation_participants cp
       join messages m on m.conversation_id = cp.conversation_id
      where cp.participant_kind = $1 and cp.participant_id = $2
        and (cp.last_read_at is null or m.created_at > cp.last_read_at)
        and not (m.sender_kind = $1 and m.sender_id = $2)`,
    [actor.kind, actor.id],
  )) as Array<{ n: number | string }>;
  return Number(rows[0]?.n ?? 0);
}
