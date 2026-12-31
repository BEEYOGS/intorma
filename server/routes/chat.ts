/**
 * Percakapan umum pelanggan <-> studio.
 *
 * Semua route memeriksa identitas di server. Pelanggan hanya dapat membuka
 * percakapan dengan nomor WA miliknya; admin harus membawa bearer token valid.
 */
import express from 'express';
import { normalizeWA } from '../../src/lib/format';
import { messageBodyError, messageSnippet, normalizeMessageBody } from '../../src/lib/messages';
import { getEnv } from '../env';
import { uploadFileAccessToken } from '../gateways/drive';
import { deliverPush } from '../gateways/push';
import {
  archiveGowaChat,
  cleanWaDisplayName,
  defaultFilenameForWaMedia,
  deleteGowaMessageForMe,
  editGowaMessage,
  fetchGowaAvatarImage,
  fetchGowaChatMessages,
  fetchGowaChats,
  fetchGowaContactsDetailed,
  fetchGowaMessageMedia,
  fetchGowaUserInfo,
  forwardGowaMessage,
  inspectWebpStickerBuffer,
  isPlaceholderCustomerName,
  markGowaChatRead,
  mimeFromWaMediaType,
  muteGowaChat,
  pinGowaChat,
  pinGowaMessage,
  reactGowaMessage,
  revokeGowaMessage,
  revokeGowaStatus,
  sendGowaChatPresence,
  sendGowaContact,
  sendGowaLocation,
  sendGowaMediaBuffer,
  sendGowaPoll,
  sendGowaTextStatus,
  sendWhatsAppMessage,
  starGowaMessage,
  subscribeGowaPresence,
  verifyWaAvatarAccessToken,
  verifyWaMediaAccessToken,
  verifyWaStatusMediaAccessToken,
  verifyWaStickerAudioAccessToken,
  waAvatarAccessToken,
  waMediaAccessToken,
  waStickerAudioAccessToken,
} from '../gateways/whatsapp';
import { isConversationId, resolveChatCaller, type ChatCaller } from '../lib/chat-auth';
import { buildMessagingCapabilities } from '../lib/messaging-capabilities';
import { badRequest, forbidden, notFound, unauthorized } from '../lib/responses';
import { writeLimiter } from '../lib/rate-limit';
import { logger } from '../logger';
import { storeRepo, type ChatConversationRecord, type ChatMessageRecord } from '../store';

const MAX_CLIENT_MESSAGE_ID = 80;

/** Pola kode upload (lihat routes/drive.ts: `u` + sesi + timestamp base36). */
const ATTACHMENT_CODE_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;

/**
 * Tambahkan URL bertanda tangan pada metadata lampiran.
 *
 * Kode upload bukan rahasia (mudah ditebak), jadi unduhan harus lewat
 * `?t=<HMAC>`; identitas pemanggil tidak dipakai untuk menyusun tautan ini
 * karena penerima cukup menjadi anggota percakapan untuk membacanya.
 */
function withAttachmentUrl<T extends ChatMessageRecord>(
  message: T,
  conversationWa?: string,
): T {
  if (!message.attachment) return message;
  const code = message.attachment.code;
  if (code.startsWith('wamedia-') && conversationWa) {
    const waMsgId = code.slice('wamedia-'.length);
    const cleanWa = normalizeWA(conversationWa);
    if (cleanWa && waMsgId) {
      return {
        ...message,
        attachment: {
          ...message.attachment,
          url: `/api/chat/wa/media/${cleanWa}/${encodeURIComponent(waMsgId)}?t=${waMediaAccessToken(cleanWa, waMsgId)}`,
        },
      };
    }
  }
  return {
    ...message,
    attachment: {
      ...message.attachment,
      url: `/api/upload/${code}?t=${uploadFileAccessToken(code)}`,
    },
  };
}

function waAttachmentFromGowaMsg(msg: {
  id: string;
  mediaType: string | null;
  filename: string | null;
  fileLength: number | null;
  viewOnce?: boolean;
}): { code: string; name: string; mime: string; size: number } | null {
  const mt = String(msg.mediaType ?? '').trim().toLowerCase();
  if (!mt || mt === 'call' || mt === 'location' || mt === 'contact' || mt === 'vcard') return null;
  if (msg.viewOnce && (mt === 'view_once' || mt === 'viewonce')) return null;
  const cleanId = msg.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 56);
  if (!cleanId) return null;
  const baseName = defaultFilenameForWaMedia(mt, msg.filename);
  const name = msg.viewOnce && !/^sekali[-_ ]?lihat/i.test(baseName)
    ? `sekali-lihat-${baseName}`
    : baseName;
  return {
    code: `wamedia-${cleanId}`,
    name,
    mime: mimeFromWaMediaType(mt, msg.filename),
    size: Math.max(0, Number(msg.fileLength ?? 0) || 0),
  };
}

function captionBodyForGowaMsg(
  content: string,
  hasAttachment: boolean,
  forwarded?: boolean,
): string {
  const base =
    !hasAttachment
      ? content
      : /^\[(Foto|Video|Pesan suara|Media) sekali lihat\]/i.test(content.trim())
        ? content
        : /^\[(Gambar|Video|Dokumen|Pesan suara|Stiker suara|Stiker|Media) WhatsApp/.test(content.trim())
          ? ''
          : content;
  if (!forwarded) return base;
  if (/^\[Diteruskan\]/i.test(base.trim())) return base;
  return base ? `[Diteruskan]\n${base}` : '[Diteruskan]';
}

function enrichMessagesWithStickerAudio<T extends ChatMessageRecord>(
  messages: T[],
  conversationWa: string,
  audioMetas: Array<{ message_id: string; duration_sec: number }>,
): T[] {
  const byMessageId = new Map(audioMetas.map((m) => [m.message_id, m] as const));
  return messages.map((msg) => {
    const base = withAttachmentUrl(msg, conversationWa);
    if (!base.attachment) return base;
    const audioMeta = byMessageId.get(base.id);
    const nameLooksSound = /stiker[-_ ]?suara|audio[-_ ]?sticker|sound[-_ ]?sticker/i.test(
      base.attachment.name || '',
    );
    if (!audioMeta && !nameLooksSound) return base;
    return {
      ...base,
      attachment: {
        ...base.attachment,
        ...(audioMeta || nameLooksSound ? { is_sound_sticker: true } : {}),
        ...(audioMeta
          ? {
              sticker_audio_url: `/api/chat/wa/sticker-audio/${encodeURIComponent(base.id)}?t=${waStickerAudioAccessToken(base.id)}`,
              ...(audioMeta.duration_sec > 0 ? { sticker_audio_duration: audioMeta.duration_sec } : {}),
            }
          : {}),
      },
    };
  });
}

function parseLimit(raw: unknown, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(1, Math.min(60, Math.floor(value))) : fallback;
}

async function ownedConversation(
  caller: ChatCaller,
  id: string,
): Promise<ChatConversationRecord | null> {
  if (!isConversationId(id)) return null;
  const conversation = await storeRepo.getChatConversation(id);
  if (!conversation) return null;
  if (caller.role === 'customer' && conversation.customer_wa !== caller.ref) return null;
  return conversation;
}

async function displayNameFor(caller: ChatCaller): Promise<string> {
  if (caller.role === 'admin') return caller.actor ? `Studio · ${caller.actor}` : 'Studio in.torma';
  const profile = await storeRepo.getCustomerProfile(caller.ref).catch(() => null);
  return profile?.name || 'Pelanggan';
}

function waAvatarProxyUrl(wa: string): string | undefined {
  const env = getEnv();
  const clean = normalizeWA(wa);
  if (!clean || env.waProvider !== 'gowa' || !env.waConfigured) return undefined;
  return `/api/chat/wa/avatar/${clean}?t=${waAvatarAccessToken(clean)}`;
}

function enrichConversationWithContact<
  T extends {
    customer_wa: string;
    customer_name: string;
    avatar_url?: string;
    wa_name?: string;
    last_seen_at?: string | null;
    presence_state?: string;
    presence_updated_at?: string | null;
  },
>(
  conversation: T,
  contactMap: Map<
    string,
    {
      display_name: string;
      last_seen_at?: string | null;
      presence_state?: string;
      presence_updated_at?: string | null;
    }
  >,
  isAdmin: boolean,
): T {
  const wa = normalizeWA(conversation.customer_wa);
  const contact = contactMap.get(wa);
  const waName = cleanWaDisplayName(contact?.display_name);
  const resolvedName =
    isPlaceholderCustomerName(conversation.customer_name) && waName
      ? waName
      : conversation.customer_name;
  return {
    ...conversation,
    customer_name: resolvedName,
    ...(waName ? { wa_name: waName } : {}),
    ...(isAdmin ? { avatar_url: waAvatarProxyUrl(wa) } : {}),
    ...(isAdmin && contact?.last_seen_at ? { last_seen_at: contact.last_seen_at } : {}),
    ...(isAdmin && contact?.presence_state ? { presence_state: contact.presence_state } : {}),
    ...(isAdmin && contact?.presence_updated_at
      ? { presence_updated_at: contact.presence_updated_at }
      : {}),
  };
}

function safeWaMessageClientId(rawId: string): string | null {
  const clean = rawId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 72);
  if (!clean) return null;
  const candidate = `wa-${clean}`;
  return candidate.length >= 8 ? candidate : null;
}

async function sendChatPush(
  conversation: ChatConversationRecord,
  recipient: ChatCaller,
  senderName: string,
  body: string,
): Promise<void> {
  const prefs = await storeRepo.getNotificationPreferences(recipient.role, recipient.ref);
  if (!prefs.push_enabled) return;
  const records = await storeRepo
    .getPushSubscriptions(recipient.role, recipient.role === 'customer' ? recipient.ref : null)
    .catch(logger.swallow([], { msg: 'getPushSubscriptions failed (chat)' }));
  if (records.length === 0) return;
  const isAdminRecipient = recipient.role === 'admin';
  const result = await deliverPush(records, {
    title: isAdminRecipient ? `Pesan baru dari ${senderName}` : 'Pesan baru dari in.torma',
    body: messageSnippet(body, 140),
    url: isAdminRecipient
      ? `/admin/pesan?chat=${conversation.id}`
      : `/chat/${conversation.id}`,
    tag: `chat-${conversation.id}`,
    data: { kind: 'chat', conversationId: conversation.id },
  });
  if (result.deadEndpoints?.length) {
    await Promise.all(
      result.deadEndpoints.map((endpoint) =>
        storeRepo.deletePushSubscription(endpoint).catch(() => 0),
      ),
    );
  }
}

const ORDER_CHAT_SYNC_TTL_MS = 60_000;
const orderChatSyncState = new Map<string, { at: number; promise: Promise<number> | null }>();

async function maybeSyncOrderMessages(scopeWa?: string): Promise<void> {
  const key = scopeWa || '__all__';
  const now = Date.now();
  const prev = orderChatSyncState.get(key);
  if (prev?.promise) {
    await prev.promise.catch(() => 0);
    return;
  }
  if (prev && now - prev.at < ORDER_CHAT_SYNC_TTL_MS) return;
  const p = storeRepo
    .syncOrderMessagesToChat(scopeWa ? { wa: scopeWa } : undefined)
    .catch(logger.swallow(0, { msg: 'syncOrderMessagesToChat failed (list conversations)' }))
    .finally(() => {
      const cur = orderChatSyncState.get(key);
      if (cur) cur.promise = null;
    });
  orderChatSyncState.set(key, { at: now, promise: p });
  await p;
}

export function mountChatRoutes(app: express.Express): void {
  app.get('/api/chat/conversations', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    await maybeSyncOrderMessages(caller.role === 'customer' ? caller.ref : undefined);
    const [conversations, contacts] = await Promise.all([
      storeRepo.listChatConversations({ role: caller.role, ref: caller.ref }),
      caller.role === 'admin'
        ? storeRepo.listWaContacts('', 400).catch(() => [])
        : Promise.resolve([]),
    ]);
    const contactMap = new Map(contacts.map((c) => [c.wa, c] as const));
    res.set('cache-control', 'no-store');
    res.json({
      conversations: conversations.map((c) =>
        enrichConversationWithContact(c, contactMap, caller.role === 'admin'),
      ),
    });
  });

  // Proxy foto profil WhatsApp same-origin agar CSP `img-src 'self'` tetap ketat.
  // Tambah `?full=1` untuk resolusi penuh (lightbox profil).
  app.get('/api/chat/wa/avatar/:wa', async (req, res) => {
    const wa = normalizeWA(String(req.params.wa ?? ''));
    if (!wa || !verifyWaAvatarAccessToken(wa, req.query.t)) {
      return res.status(403).end();
    }
    const full = req.query.full === '1' || req.query.full === 'true';
    const avatar = await fetchGowaAvatarImage(wa, full);
    if (!avatar.ok || !avatar.body) {
      res.set('cache-control', 'private, max-age=300');
      return res.status(404).end();
    }
    res.set('content-type', avatar.contentType || 'image/jpeg');
    res.set('cache-control', 'private, max-age=3600');
    return res.status(200).send(avatar.body);
  });

  // Proxy media Snap / Status WA (`status@broadcast`) same-origin bertanda tangan.
  app.get('/api/chat/wa/status-media/:waMessageId', async (req, res) => {
    const waMessageId = String(req.params.waMessageId ?? '').trim();
    if (!waMessageId || !verifyWaStatusMediaAccessToken(waMessageId, req.query.t)) {
      return res.status(403).end();
    }
    const media = await fetchGowaMessageMedia('status@broadcast', waMessageId);
    if (!media.ok || !media.body) {
      res.set('cache-control', 'private, max-age=60');
      return res.status(media.status === 404 ? 404 : 502).end();
    }
    res.set('content-type', media.contentType || 'application/octet-stream');
    res.set('cache-control', 'private, max-age=3600');
    return res.status(200).send(media.body);
  });

  // Daftar Snap / Status WhatsApp aktif (24 jam terakhir).
  app.get('/api/chat/wa/statuses', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat melihat Snap WhatsApp.');
    }
    const [statuses, contacts] = await Promise.all([
      storeRepo.listWaStatuses(),
      storeRepo.listWaContacts('', 1000).catch(() => []),
    ]);
    const contactMap = new Map(contacts.map((c) => [c.wa, c] as const));
    res.set('cache-control', 'no-store');
    res.json({
      statuses: statuses.map((s) => {
        const contact = s.author_wa ? contactMap.get(normalizeWA(s.author_wa)) : undefined;
        const resolvedName = s.is_own
          ? s.author_name || 'Studio in.torma'
          : cleanWaDisplayName(contact?.display_name) || s.author_name || (s.author_wa ? `+${s.author_wa}` : 'Kontak WA');
        return {
          id: s.id,
          author_wa: s.author_wa,
          author_name: resolvedName,
          ...(s.author_wa && !s.is_own ? { author_avatar_url: waAvatarProxyUrl(s.author_wa) } : {}),
          is_own: s.is_own,
          media_kind: s.media_kind,
          body: s.body,
          bg_color: s.bg_color,
          text_color: s.text_color,
          media_url: s.media_data || s.media_url,
          media_mime: s.media_mime,
          viewers: s.viewers.map((v) => {
            const vc = contactMap.get(normalizeWA(v.wa));
            return {
              wa: v.wa,
              name: cleanWaDisplayName(vc?.display_name) || v.name || `+${v.wa}`,
              ...(waAvatarProxyUrl(v.wa) ? { avatar_url: waAvatarProxyUrl(v.wa) } : {}),
              viewed_at: v.viewed_at,
            };
          }),
          created_at: s.created_at,
          expires_at: s.expires_at,
        };
      }),
    });
  });

  // Terbitkan Snap / Status WhatsApp (teks berwarna atau foto/video/audio) ke status@broadcast.
  app.post('/api/chat/wa/statuses', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat membuat Snap WhatsApp.');
    }
    const kind = String(req.body?.kind ?? 'text').trim() as 'text' | 'image' | 'video' | 'audio';
    if (!['text', 'image', 'video', 'audio'].includes(kind)) {
      return badRequest(res, 'Jenis Snap tidak valid.');
    }
    let statusId = `st-${Date.now()}`;
    let bodyText = '';
    let bgColor = '#111b21';
    let textColor = '#ffffff';
    let mediaMime = '';
    let mediaData: string | null = null;

    if (kind === 'text') {
      bodyText = String(req.body?.text ?? '').trim().slice(0, 700);
      if (!bodyText) return badRequest(res, 'Teks Snap wajib diisi.');
      bgColor = /^#[0-9a-fA-F]{6}$/.test(req.body?.backgroundColor ?? '')
        ? String(req.body.backgroundColor)
        : '#111b21';
      textColor = /^#[0-9a-fA-F]{6}$/.test(req.body?.textColor ?? '')
        ? String(req.body.textColor)
        : '#ffffff';
      const sent = await sendGowaTextStatus({
        text: bodyText,
        backgroundColor: bgColor,
        textColor,
      });
      if (!sent.ok) return res.status(422).json({ ok: false, error: sent.error });
      if (sent.messageId) statusId = sent.messageId;
    } else {
      const rawBase64 = String(req.body?.base64 ?? '').trim();
      const filename = String(req.body?.filename ?? 'snap').trim().slice(0, 140) || 'snap';
      mediaMime = String(req.body?.mime ?? 'application/octet-stream').trim().slice(0, 120);
      bodyText = String(req.body?.caption ?? '').trim().slice(0, 700);
      if (!rawBase64) return badRequest(res, 'Berkas Snap tidak ditemukan.');
      const cleanB64 = rawBase64.includes(',') ? rawBase64.slice(rawBase64.indexOf(',') + 1) : rawBase64;
      const buffer = Buffer.from(cleanB64, 'base64');
      if (buffer.length === 0 || buffer.length > 3.5 * 1024 * 1024) {
        return badRequest(res, 'Ukuran media Snap maksimal 3,5 MB.');
      }
      const sent = await sendGowaMediaBuffer({
        to: 'status@broadcast',
        kind,
        buffer,
        filename,
        mime: mediaMime,
        caption: bodyText,
      });
      if (!sent.ok) return res.status(422).json({ ok: false, error: sent.error });
      if (sent.messageId) statusId = sent.messageId;
      // Simpan data URL untuk gambar/audio/video kecil agar pratinjau Snap sendiri selalu instan.
      if (buffer.length <= 2.2 * 1024 * 1024) {
        mediaData = `data:${mediaMime || 'application/octet-stream'};base64,${cleanB64}`;
      }
    }

    const saved = await storeRepo.upsertWaStatus({
      id: statusId,
      authorWa: '',
      authorName: 'Studio in.torma',
      isOwn: true,
      mediaKind: kind,
      body: bodyText,
      bgColor,
      textColor,
      mediaMime,
      mediaData,
    });
    res.status(201).json({
      ok: true,
      status: {
        id: saved.id,
        author_wa: saved.author_wa,
        author_name: saved.author_name,
        is_own: saved.is_own,
        media_kind: saved.media_kind,
        body: saved.body,
        bg_color: saved.bg_color,
        text_color: saved.text_color,
        media_url: saved.media_data || saved.media_url,
        media_mime: saved.media_mime,
        viewers: [],
        created_at: saved.created_at,
        expires_at: saved.expires_at,
      },
    });
  });

  // Hapus / tarik Snap WhatsApp milik studio.
  app.delete('/api/chat/wa/statuses/:id', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat menghapus Snap WhatsApp.');
    }
    const id = String(req.params.id ?? '').trim();
    const existing = await storeRepo.getWaStatus(id);
    if (!existing) return notFound(res, 'Snap tidak ditemukan.');
    if (existing.is_own) {
      await revokeGowaStatus(id).catch(() => undefined);
    }
    await storeRepo.deleteWaStatus(id);
    res.json({ ok: true });
  });

  // Proxy audio Stiker Suara yang tersimpan di studio (`wa_sticker_audio`).
  app.get('/api/chat/wa/sticker-audio/:messageId', async (req, res) => {
    const messageId = String(req.params.messageId ?? '').trim();
    if (!messageId || !verifyWaStickerAudioAccessToken(messageId, req.query.t)) {
      return res.status(403).end();
    }
    const row = await storeRepo.getWaStickerAudio(messageId);
    if (!row || !row.audio_data) return res.status(404).end();
    const cleanB64 = row.audio_data.includes(',')
      ? row.audio_data.slice(row.audio_data.indexOf(',') + 1)
      : row.audio_data;
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length === 0) return res.status(404).end();
    res.set('content-type', row.audio_mime || 'audio/ogg');
    res.set('content-length', String(buf.length));
    res.set('cache-control', 'private, max-age=86400');
    return res.status(200).send(buf);
  });

  // Proxy media pesan WhatsApp (gambar/video/audio/dokumen/stiker) same-origin bertanda tangan.
  app.get('/api/chat/wa/media/:wa/:waMessageId', async (req, res) => {
    const wa = normalizeWA(String(req.params.wa ?? ''));
    const waMessageId = String(req.params.waMessageId ?? '').trim();
    if (!wa || !waMessageId || !verifyWaMediaAccessToken(wa, waMessageId, req.query.t)) {
      return res.status(403).end();
    }
    const part = String(req.query.part ?? '').toLowerCase() === 'audio' ? 'audio' : 'media';
    const media = await fetchGowaMessageMedia(wa, waMessageId, part);
    if (!media.ok || !media.body) {
      if (media.hasAudioMeta) res.set('x-wa-sticker-sound', '1');
      if (media.isAnimated) res.set('x-wa-sticker-animated', '1');
      res.set('cache-control', 'private, max-age=60');
      return res.status(media.status === 404 ? 404 : 502).end();
    }
    const ct = media.contentType || 'application/octet-stream';
    if (ct.toLowerCase().includes('image/webp')) {
      const info = inspectWebpStickerBuffer(media.body);
      if (info.isAnimated) res.set('x-wa-sticker-animated', '1');
      if (info.hasAudioMeta) res.set('x-wa-sticker-sound', '1');
    }
    const previewable =
      ct.startsWith('image/') ||
      ct.startsWith('video/') ||
      ct.startsWith('audio/') ||
      ct === 'application/pdf';
    res.set('content-type', ct);
    if (media.filename) {
      const safeName = media.filename.replace(/["\\\r\n]/g, '_');
      res.set(
        'content-disposition',
        `${previewable ? 'inline' : 'attachment'}; filename="${safeName}"`,
      );
    }
    res.set('cache-control', 'private, max-age=3600');
    return res.status(200).send(media.body);
  });

  // Kirim gambar / video / audio / dokumen langsung ke WhatsApp via GoWA (<= 3.2 MB base64 JSON).
  app.post('/api/chat/conversations/:id/wa-media', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengirim media WhatsApp.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const rawBase64 = String(req.body?.base64 ?? '').trim();
    const filename = String(req.body?.filename ?? 'media').trim().slice(0, 140) || 'media';
    const mime = String(req.body?.mime ?? 'application/octet-stream').trim().slice(0, 120);
    const caption = normalizeMessageBody(req.body?.caption ?? '').slice(0, 1000);
    const replyMessageId = String(req.body?.replyMessageId ?? '').trim() || undefined;
    if (!rawBase64) return badRequest(res, 'Data berkas tidak ditemukan.');
    const cleanB64 = rawBase64.includes(',') ? rawBase64.slice(rawBase64.indexOf(',') + 1) : rawBase64;
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.length === 0 || buffer.length > 3.5 * 1024 * 1024) {
      return badRequest(res, 'Ukuran media langsung maksimal 3,5 MB (gunakan Google Drive untuk file besar).');
    }
    const forcedSticker = Boolean(req.body?.asSticker);
    const ptt = Boolean(req.body?.ptt);
    const rawAudioBase64 = String(req.body?.audioBase64 ?? '').trim();
    const audioMime = String(req.body?.audioMime ?? 'audio/ogg').trim().slice(0, 80);
    const audioDurationSec = Math.max(0, Math.min(30, Math.round(Number(req.body?.audioDurationSec) || 0)));
    const sendAudioToWa = req.body?.sendAudioToWa !== false;
    let stickerAudioBuffer: Buffer | null = null;
    if (forcedSticker && rawAudioBase64) {
      if (!audioMime.toLowerCase().startsWith('audio/')) {
        return badRequest(res, 'Format klip suara stiker harus audio (OGG/MP3/WAV/M4A/WebM).');
      }
      const cleanAudioB64 = rawAudioBase64.includes(',')
        ? rawAudioBase64.slice(rawAudioBase64.indexOf(',') + 1)
        : rawAudioBase64;
      const parsedAudio = Buffer.from(cleanAudioB64, 'base64');
      if (parsedAudio.length === 0 || parsedAudio.length > 1.5 * 1024 * 1024) {
        return badRequest(res, 'Ukuran klip suara stiker maksimal 1,5 MB.');
      }
      stickerAudioBuffer = parsedAudio;
    }
    const kind: 'image' | 'video' | 'audio' | 'document' | 'sticker' =
      forcedSticker && mime.startsWith('image/')
        ? 'sticker'
        : mime.startsWith('image/')
          ? 'image'
          : mime.startsWith('video/')
            ? 'video'
            : mime.startsWith('audio/')
              ? 'audio'
              : 'document';
    const sent = await sendGowaMediaBuffer({
      to: conversation.customer_wa,
      kind,
      buffer,
      filename,
      mime,
      caption,
      replyMessageId,
      ptt,
    });
    if (!sent.ok) {
      return res.status(422).json({ ok: false, error: sent.error || 'Gagal mengirim media ke WhatsApp.' });
    }
    const waId = (sent.messageId || `out-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 56);
    const storedName =
      kind === 'sticker'
        ? stickerAudioBuffer
          ? 'stiker-suara.webp'
          : 'stiker.webp'
        : filename;
    const storedMime = kind === 'sticker' ? 'image/webp' : mime;
    const created = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: 'studio',
      senderName: await displayNameFor(caller),
      body: kind === 'sticker' ? '' : caption,
      clientMessageId: `wa-${waId}`,
      attachment: {
        code: `wamedia-${waId}`,
        name: storedName,
        mime: storedMime,
        size: buffer.length,
      },
    });
    let audioMetas: Array<{ message_id: string; duration_sec: number }> = [];
    if (stickerAudioBuffer) {
      await storeRepo.upsertWaStickerAudio({
        messageId: created.message.id,
        conversationId: conversation.id,
        waMessageId: waId,
        audioMime,
        audioData: stickerAudioBuffer.toString('base64'),
        audioSize: stickerAudioBuffer.length,
        durationSec: audioDurationSec,
      });
      audioMetas = [{ message_id: created.message.id, duration_sec: audioDurationSec }];
      if (sendAudioToWa) {
        const ext = audioMime.includes('mpeg')
          ? 'mp3'
          : audioMime.includes('wav')
            ? 'wav'
            : audioMime.includes('mp4')
              ? 'm4a'
              : audioMime.includes('webm')
                ? 'webm'
                : 'ogg';
        await sendGowaMediaBuffer({
          to: conversation.customer_wa,
          kind: 'audio',
          buffer: stickerAudioBuffer,
          filename: `suara-stiker.${ext}`,
          mime: audioMime,
          replyMessageId: sent.messageId || undefined,
          ptt: false,
        }).catch(() => undefined);
      }
    }
    const [enriched] = enrichMessagesWithStickerAudio(
      [created.message],
      conversation.customer_wa,
      audioMetas,
    );
    res.status(201).json({
      ok: true,
      message: enriched,
    });
  });

  // Kirim kartu kontak WhatsApp via GoWA.
  app.post('/api/chat/conversations/:id/wa-contact', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengirim kontak WhatsApp.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const contactName = String(req.body?.contactName ?? '').trim().slice(0, 80);
    const contactPhone = normalizeWA(String(req.body?.contactPhone ?? ''));
    if (!contactName || !contactPhone) return badRequest(res, 'Nama dan nomor kontak wajib diisi.');
    const sent = await sendGowaContact(conversation.customer_wa, contactName, contactPhone);
    if (!sent.ok) return res.status(422).json({ ok: false, error: sent.error });
    const waId = (sent.messageId || `cnt-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 56);
    const created = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: 'studio',
      senderName: await displayNameFor(caller),
      body: `Kontak: ${contactName} (+${contactPhone})`,
      clientMessageId: `wa-${waId}`,
    });
    res.status(201).json({ ok: true, message: created.message });
  });

  // Kirim polling WhatsApp via GoWA.
  app.post('/api/chat/conversations/:id/wa-poll', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengirim polling WhatsApp.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const question = String(req.body?.question ?? '').trim().slice(0, 255);
    const options = Array.isArray(req.body?.options)
      ? req.body.options.map((o: unknown) => String(o ?? '').trim().slice(0, 100)).filter(Boolean).slice(0, 12)
      : [];
    const maxAnswer = Number(req.body?.maxAnswer ?? 1) || 1;
    if (!question || options.length < 2) {
      return badRequest(res, 'Pertanyaan & minimal 2 opsi wajib diisi.');
    }
    const sent = await sendGowaPoll(conversation.customer_wa, question, options, maxAnswer);
    if (!sent.ok) return res.status(422).json({ ok: false, error: sent.error });
    const waId = (sent.messageId || `poll-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 56);
    const summary = `Polling: ${question}\n${options.map((o: string, i: number) => `${i + 1}. ${o}`).join('\n')}`;
    const created = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: 'studio',
      senderName: await displayNameFor(caller),
      body: summary,
      clientMessageId: `wa-${waId}`,
    });
    res.status(201).json({ ok: true, message: created.message });
  });

  // Kirim lokasi WhatsApp via GoWA.
  app.post('/api/chat/conversations/:id/wa-location', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengirim lokasi WhatsApp.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const latitude = String(req.body?.latitude ?? '').trim();
    const longitude = String(req.body?.longitude ?? '').trim();
    const name = String(req.body?.name ?? '').trim().slice(0, 120);
    const address = String(req.body?.address ?? '').trim().slice(0, 240);
    if (!latitude || !longitude) return badRequest(res, 'Koordinat lokasi tidak valid.');
    const sent = await sendGowaLocation(conversation.customer_wa, latitude, longitude, name, address);
    if (!sent.ok) return res.status(422).json({ ok: false, error: sent.error });
    const waId = (sent.messageId || `loc-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 56);
    const body = `Lokasi${name ? `: ${name}` : ''}${address ? `\n${address}` : ''}\nhttps://maps.google.com/?q=${latitude},${longitude}`;
    const created = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: 'studio',
      senderName: await displayNameFor(caller),
      body,
      clientMessageId: `wa-${waId}`,
    });
    res.status(201).json({ ok: true, message: created.message });
  });

  // Broadcast indikator mengetik ke WhatsApp pelanggan.
  app.post('/api/chat/conversations/:id/typing', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') return res.json({ ok: false });
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return res.json({ ok: false });
    const raw = String(req.body?.action ?? 'start');
    const action: 'start' | 'recording' | 'stop' =
      raw === 'stop' ? 'stop' : raw === 'recording' ? 'recording' : 'start';
    const ok = await sendGowaChatPresence(conversation.customer_wa, action).catch(() => false);
    res.json({ ok });
  });

  // Daftar kontak WhatsApp tersinkron untuk tab "Kontak WA" di inbox admin.
  app.get('/api/chat/wa/contacts', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengakses kontak WhatsApp.');
    }
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
    const contacts = await storeRepo.listWaContacts(q, 500);
    res.set('cache-control', 'no-store');
    res.json({
      contacts: contacts.map((c) => ({
        ...c,
        avatar_url: waAvatarProxyUrl(c.wa),
      })),
    });
  });

  // Sinkronisasi penuh kontak, daftar chat, perbaikan nama "Pelanggan WA",
  // dan riwayat pesan terbaru langsung dari GoWA ke database studio.
  app.post('/api/chat/wa/sync', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat menyinkronkan WhatsApp.');
    }
    const env = getEnv();
    if (env.waProvider !== 'gowa' || !env.waConfigured) {
      return res.status(422).json({
        ok: false,
        error: 'Gateway GoWA belum aktif di environment server.',
      });
    }
    const includeMessages = req.body?.includeMessages !== false;
    const warnings: string[] = [];
    let contactsSynced = 0;
    let chatsSynced = 0;
    let namesRepaired = 0;
    let messagesImported = 0;

    const [contactsRes, chatsRes] = await Promise.all([
      fetchGowaContactsDetailed(500),
      fetchGowaChats(100),
    ]);

    const upsertItems: Array<{
      wa: string;
      jid?: string;
      displayName?: string;
      fullName?: string;
      pushName?: string;
      businessName?: string;
      archived?: boolean;
    }> = [];

    if (contactsRes.ok) {
      for (const c of contactsRes.contacts) {
        upsertItems.push({
          wa: c.wa,
          jid: c.jid,
          displayName: c.displayName,
          fullName: c.fullName,
          pushName: c.pushName,
          businessName: c.businessName,
        });
      }
      contactsSynced = contactsRes.contacts.length;
    } else if (contactsRes.error) {
      warnings.push(`Kontak GoWA: ${contactsRes.error}`);
    }

    if (chatsRes.ok) {
      for (const chat of chatsRes.chats) {
        upsertItems.push({
          wa: chat.wa,
          jid: chat.jid,
          displayName: chat.name,
          archived: chat.archived,
        });
      }
    } else if (chatsRes.error) {
      warnings.push(`Daftar chat GoWA: ${chatsRes.error}`);
    }

    if (upsertItems.length > 0) {
      const upserted = await storeRepo.upsertWaContacts(upsertItems);
      namesRepaired += upserted.namesRepaired;
    }

    const syncedContacts = await storeRepo.listWaContacts('', 1000).catch(() => []);
    const contactMap = new Map(syncedContacts.map((c) => [c.wa, c] as const));

    // Pastikan setiap percakapan placeholder yang belum ada di buku alamat dicoba via /user/info (maks 10).
    const existingConvs = await storeRepo.listChatConversations({ role: 'admin', ref: 'studio' }, 200);
    const unresolved = existingConvs
      .filter((c) => isPlaceholderCustomerName(c.customer_name) && !contactMap.get(c.customer_wa)?.display_name)
      .slice(0, 10);
    for (const conv of unresolved) {
      const info = await fetchGowaUserInfo(conv.customer_wa);
      if (info.ok && info.name) {
        const up = await storeRepo.upsertWaContacts([
          {
            wa: conv.customer_wa,
            jid: `${conv.customer_wa}@s.whatsapp.net`,
            displayName: info.name,
            businessName: info.verifiedName,
          },
        ]);
        namesRepaired += up.namesRepaired;
        contactMap.set(conv.customer_wa, {
          wa: conv.customer_wa,
          jid: `${conv.customer_wa}@s.whatsapp.net`,
          display_name: info.name,
          full_name: '',
          push_name: '',
          business_name: info.verifiedName,
          archived: false,
          updated_at: new Date().toISOString(),
        });
      }
    }

    // Pastikan chat 1:1 terbaru dari GoWA muncul di daftar inbox dan (opsional) tarik pesannya.
    if (chatsRes.ok) {
      const targets = chatsRes.chats.slice(0, 25);
      for (const chat of targets) {
        const profile = await storeRepo.getCustomerProfile(chat.wa).catch(() => null);
        const contactName = cleanWaDisplayName(contactMap.get(chat.wa)?.display_name);
        const name = cleanWaDisplayName(profile?.name) || contactName || chat.name || '';
        const conv = await storeRepo.getOrCreateChatConversation({
          customerWa: chat.wa,
          customerName: name,
          subject: 'WhatsApp',
        });
        if (chat.archived) {
          await storeRepo.upsertWaChatMeta(conv.id, { archived: true }).catch(() => undefined);
        }
        chatsSynced += 1;

        if (includeMessages && chatsSynced <= 12) {
          const hist = await fetchGowaChatMessages(chat.jid || chat.wa, 25, 0);
          if (!hist.ok) continue;
          if (hist.chatName && isPlaceholderCustomerName(conv.customer_name)) {
            await storeRepo.upsertWaContacts([
              { wa: chat.wa, jid: chat.jid, displayName: hist.chatName },
            ]);
            namesRepaired += 1;
          }
          const ordered = [...hist.messages].reverse();
          for (const msg of ordered) {
            const clientId = safeWaMessageClientId(msg.id);
            const waAtt = waAttachmentFromGowaMsg(msg);
            const senderName = msg.isFromMe
              ? 'Studio (WhatsApp)'
              : cleanWaDisplayName(msg.senderDisplayName) || name || `+${chat.wa}`;
            const created = await storeRepo.createChatMessage({
              conversationId: conv.id,
              sender: msg.isFromMe ? 'studio' : 'customer',
              senderName,
              body: captionBodyForGowaMsg(msg.content, Boolean(waAtt), msg.forwarded),
              clientMessageId: clientId,
              createdAt: msg.timestamp || null,
              attachment: waAtt,
            });
            if (created.created) messagesImported += 1;
            else if (waAtt && clientId) {
              await storeRepo.backfillChatMessageAttachment(conv.id, clientId, waAtt).catch(() => false);
            }
          }
        }
      }
    }

    res.json({
      ok: true,
      contactsSynced,
      chatsSynced,
      namesRepaired,
      messagesImported,
      warnings,
    });
  });

  // Tarik riwayat pesan dan segarkan nama kontak untuk satu percakapan dari GoWA.
  app.post('/api/chat/conversations/:id/wa-sync', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat menyinkronkan riwayat WhatsApp.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const env = getEnv();
    if (env.waProvider !== 'gowa' || !env.waConfigured) {
      return res.status(422).json({ ok: false, error: 'Gateway GoWA belum aktif.' });
    }
    const [hist, info] = await Promise.all([
      fetchGowaChatMessages(conversation.customer_wa, 60, 0),
      fetchGowaUserInfo(conversation.customer_wa),
    ]);
    const resolvedName =
      cleanWaDisplayName(info.name) || cleanWaDisplayName(hist.chatName);
    if (resolvedName) {
      await storeRepo.upsertWaContacts([
        {
          wa: conversation.customer_wa,
          jid: `${conversation.customer_wa}@s.whatsapp.net`,
          displayName: resolvedName,
          businessName: info.verifiedName,
        },
      ]);
      if (isPlaceholderCustomerName(conversation.customer_name)) {
        await storeRepo.updateChatConversation(conversation.id, {
          customerName: resolvedName,
        });
      }
    }
    let imported = 0;
    if (hist.ok) {
      const ordered = [...hist.messages].reverse();
      for (const msg of ordered) {
        const clientId = safeWaMessageClientId(msg.id);
        const waAtt = waAttachmentFromGowaMsg(msg);
        const senderName = msg.isFromMe
          ? 'Studio (WhatsApp)'
          : cleanWaDisplayName(msg.senderDisplayName) ||
            resolvedName ||
            (isPlaceholderCustomerName(conversation.customer_name)
              ? `+${conversation.customer_wa}`
              : conversation.customer_name);
        const created = await storeRepo.createChatMessage({
          conversationId: conversation.id,
          sender: msg.isFromMe ? 'studio' : 'customer',
          senderName,
          body: captionBodyForGowaMsg(msg.content, Boolean(waAtt), msg.forwarded),
          clientMessageId: clientId,
          createdAt: msg.timestamp || null,
          attachment: waAtt,
        });
        if (created.created) imported += 1;
        else if (waAtt && clientId) {
          await storeRepo.backfillChatMessageAttachment(conversation.id, clientId, waAtt).catch(() => false);
        }
      }
    }
    res.json({
      ok: hist.ok || info.ok,
      imported,
      name: resolvedName || conversation.customer_name,
      error: !hist.ok ? hist.error : undefined,
    });
  });

  // Kirim reaksi emoji ke pesan WhatsApp melalui GoWA & simpan ke wa_message_meta.
  app.post('/api/chat/conversations/:id/wa-react', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengirim reaksi WhatsApp.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const waMessageId = String(req.body?.waMessageId ?? '').trim();
    const messageId = String(req.body?.messageId ?? '').trim();
    const emoji = String(req.body?.emoji ?? '').trim().slice(0, 8);
    if (!waMessageId && !messageId) return badRequest(res, 'ID pesan tidak valid.');
    if (messageId) {
      await storeRepo
        .upsertMessageMeta({
          messageId,
          conversationId: conversation.id,
          waMessageId,
          reaction: emoji,
        })
        .catch(() => undefined);
    }
    if (waMessageId) {
      const env = getEnv();
      if (env.waProvider === 'gowa' && env.waConfigured) {
        const reacted = await reactGowaMessage(waMessageId, conversation.customer_wa, emoji);
        if (!reacted.ok) return res.status(422).json({ ok: false, error: reacted.error });
      }
    }
    res.json({ ok: true, reaction: emoji });
  });

  // Edit isi pesan sendiri (tersimpan di DB + diteruskan ke GoWA bila pesan WA).
  app.patch('/api/chat/conversations/:id/messages/:messageId', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const messageId = String(req.params.messageId ?? '').trim();
    const existing = await storeRepo.getChatMessageById(conversation.id, messageId);
    if (!existing) return notFound(res, 'Pesan tidak ditemukan.');
    const ownRole = caller.role === 'admin' ? 'studio' : 'customer';
    if (existing.sender !== ownRole) {
      return forbidden(res, 'Hanya dapat mengedit pesan milik sendiri.');
    }
    const body = normalizeMessageBody(req.body?.body);
    const bodyError = messageBodyError(body);
    if (bodyError) return badRequest(res, bodyError);
    const updated = await storeRepo.editChatMessage(conversation.id, messageId, body);
    if (!updated) return notFound(res, 'Pesan tidak dapat diedit.');
    const waId = existing.client_message_id?.startsWith('wa-')
      ? existing.client_message_id.slice(3)
      : '';
    if (waId && caller.role === 'admin') {
      void editGowaMessage(waId, conversation.customer_wa, body).catch(() => undefined);
    }
    res.json({ ok: true, message: withAttachmentUrl(updated) });
  });

  // Hapus pesan (soft-delete di DB + revoke/delete di GoWA bila pesan WA).
  app.delete('/api/chat/conversations/:id/messages/:messageId', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const messageId = String(req.params.messageId ?? '').trim();
    const existing = await storeRepo.getChatMessageById(conversation.id, messageId);
    if (!existing) return notFound(res, 'Pesan tidak ditemukan.');
    const ownRole = caller.role === 'admin' ? 'studio' : 'customer';
    if (caller.role !== 'admin' && existing.sender !== ownRole) {
      return forbidden(res, 'Hanya dapat menghapus pesan milik sendiri.');
    }
    const deleted = await storeRepo.deleteChatMessage(conversation.id, messageId);
    if (!deleted) return notFound(res, 'Pesan tidak ditemukan.');
    const waId = existing.client_message_id?.startsWith('wa-')
      ? existing.client_message_id.slice(3)
      : '';
    const forEveryone = req.query.forEveryone === '1' && existing.sender === ownRole;
    if (waId && caller.role === 'admin') {
      if (forEveryone) {
        void revokeGowaMessage(waId, conversation.customer_wa).catch(() => undefined);
      } else {
        void deleteGowaMessageForMe(waId, conversation.customer_wa).catch(() => undefined);
      }
    }
    res.json({ ok: true, message: withAttachmentUrl(deleted) });
  });

  // Toggle bintang / semat pesan (+ sinkron ke GoWA bila tersedia).
  app.post('/api/chat/conversations/:id/messages/:messageId/meta', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const messageId = String(req.params.messageId ?? '').trim();
    const existing = await storeRepo.getChatMessageById(conversation.id, messageId);
    if (!existing) return notFound(res, 'Pesan tidak ditemukan.');
    const waId = existing.client_message_id?.startsWith('wa-')
      ? existing.client_message_id.slice(3)
      : '';
    const starred = typeof req.body?.starred === 'boolean' ? req.body.starred : undefined;
    const pinned = typeof req.body?.pinned === 'boolean' ? req.body.pinned : undefined;
    const meta = await storeRepo.upsertMessageMeta({
      messageId,
      conversationId: conversation.id,
      waMessageId: waId,
      starred,
      pinned,
    });
    if (waId && caller.role === 'admin') {
      if (starred !== undefined) {
        void starGowaMessage(waId, conversation.customer_wa, starred).catch(() => undefined);
      }
      if (pinned !== undefined) {
        void pinGowaMessage(waId, conversation.customer_wa, pinned).catch(() => undefined);
      }
    }
    res.json({ ok: true, meta });
  });

  // Teruskan pesan ke percakapan lain (+ forward via GoWA bila tersedia).
  app.post('/api/chat/conversations/:id/messages/:messageId/forward', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat meneruskan pesan.');
    }
    const source = await ownedConversation(caller, String(req.params.id));
    if (!source) return notFound(res, 'Percakapan asal tidak ditemukan.');
    const messageId = String(req.params.messageId ?? '').trim();
    const existing = await storeRepo.getChatMessageById(source.id, messageId);
    if (!existing || existing.deleted_at) return notFound(res, 'Pesan tidak ditemukan.');
    const targetConversationId = String(req.body?.targetConversationId ?? '').trim();
    const target = await ownedConversation(caller, targetConversationId);
    if (!target) return notFound(res, 'Percakapan tujuan tidak ditemukan.');
    const text =
      existing.body ||
      (existing.attachment ? `Lampiran: ${existing.attachment.name}` : '');
    if (!text) return badRequest(res, 'Pesan kosong tidak dapat diteruskan.');
    const forwarded = await storeRepo.createChatMessage({
      conversationId: target.id,
      sender: 'studio',
      senderName: await displayNameFor(caller),
      body: text,
      clientMessageId: `fwd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      attachment: existing.attachment,
    });
    const env = getEnv();
    if (env.waProvider === 'gowa' && env.waConfigured) {
      const waId = existing.client_message_id?.startsWith('wa-')
        ? existing.client_message_id.slice(3)
        : '';
      if (waId) {
        const fw = await forwardGowaMessage(waId, target.customer_wa);
        if (!fw.ok) void sendWhatsAppMessage(target.customer_wa, text).catch(() => undefined);
      } else {
        void sendWhatsAppMessage(target.customer_wa, text).catch(() => undefined);
      }
    }
    res.status(201).json({ ok: true, message: withAttachmentUrl(forwarded.message) });
  });

  // Ubah nama kontak atau buka/tutup percakapan (admin saja).
  app.patch('/api/chat/conversations/:id', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengubah percakapan.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const customerName =
      typeof req.body?.customerName === 'string'
        ? req.body.customerName.trim().slice(0, 80)
        : undefined;
    const status =
      req.body?.status === 'open' || req.body?.status === 'closed'
        ? (req.body.status as 'open' | 'closed')
        : undefined;
    const updated = await storeRepo.updateChatConversation(conversation.id, {
      customerName,
      status,
    });
    if (!updated) return notFound(res, 'Percakapan tidak ditemukan.');
    if (customerName && !isPlaceholderCustomerName(customerName)) {
      await storeRepo
        .upsertWaContacts([
          {
            wa: updated.customer_wa,
            jid: `${updated.customer_wa}@s.whatsapp.net`,
            fullName: customerName,
            displayName: customerName,
          },
        ])
        .catch(() => undefined);
    }
    const summary = await storeRepo.getChatConversationSummary(updated.id, {
      role: caller.role,
      ref: caller.ref,
    });
    const contacts = await storeRepo.listWaContacts(updated.customer_wa, 5).catch(() => []);
    res.json({
      conversation: summary
        ? enrichConversationWithContact(
            summary,
            new Map(contacts.map((c) => [c.wa, c] as const)),
            true,
          )
        : null,
    });
  });

  app.get('/api/chat/unread', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    // Sumber yang sama dengan /api/inbox: pesan chat + pesan pesanan. Badge
    // lonceng tidak boleh berbeda dengan daftar kotak masuk.
    const unread = await storeRepo.getUnreadTotals(caller.role, caller.ref);
    res.set('cache-control', 'no-store');
    // `total` dipertahankan demi klien lama; `chat`/`order` untuk rincian.
    res.json({ total: unread.total, chat: unread.chat, order: unread.order });
  });

  // Pelanggan membuat percakapan untuk dirinya sendiri; admin boleh membuka
  // percakapan dengan nomor WA mana pun (termasuk kontak WA yang belum memesan).
  app.post('/api/chat/conversations', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const requestedWa =
      caller.role === 'admin' ? normalizeWA(String(req.body?.customerWa ?? '')) : caller.ref;
    if (!requestedWa) return badRequest(res, 'Nomor WhatsApp pelanggan tidak valid.');
    if (caller.role === 'customer' && requestedWa !== caller.ref) {
      return forbidden(res, 'Tidak dapat membuka percakapan pelanggan lain.');
    }
    const profile = await storeRepo.getCustomerProfile(requestedWa).catch(() => null);
    if (caller.role === 'customer' && !profile) {
      return notFound(res, 'Pelanggan dengan nomor ini belum memiliki pesanan.');
    }
    const waContact =
      caller.role === 'admin'
        ? await storeRepo.getWaContact(requestedWa).catch(() => null)
        : null;
    let resolvedName =
      cleanWaDisplayName(profile?.name) ||
      cleanWaDisplayName(waContact?.display_name) ||
      cleanWaDisplayName(req.body?.customerName);
    if (caller.role === 'admin' && !resolvedName) {
      const env = getEnv();
      if (env.waProvider === 'gowa' && env.waConfigured) {
        const info = await fetchGowaUserInfo(requestedWa).catch(() => null);
        if (info?.name) {
          resolvedName = info.name;
          await storeRepo
            .upsertWaContacts([
              {
                wa: requestedWa,
                jid: `${requestedWa}@s.whatsapp.net`,
                displayName: info.name,
                businessName: info.verifiedName,
              },
            ])
            .catch(() => undefined);
        }
      }
    }
    const conversation = await storeRepo.getOrCreateChatConversation({
      customerWa: requestedWa,
      customerName: resolvedName,
      subject: String(req.body?.subject ?? (caller.role === 'admin' && !profile ? 'WhatsApp' : '')).slice(0, 120),
    });
    const summary = await storeRepo.getChatConversationSummary(conversation.id, {
      role: caller.role,
      ref: caller.ref,
    });
    res.status(201).json({
      conversation: summary
        ? enrichConversationWithContact(
            summary,
            waContact ? new Map([[waContact.wa, waContact]]) : new Map(),
            caller.role === 'admin',
          )
        : conversation,
    });
  });

  app.get('/api/chat/conversations/:id', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const summary = await storeRepo.getChatConversationSummary(conversation.id, {
      role: caller.role,
      ref: caller.ref,
    });
    const contacts =
      caller.role === 'admin'
        ? await storeRepo.listWaContacts(conversation.customer_wa, 5).catch(() => [])
        : [];
    res.set('cache-control', 'no-store');
    res.json({
      conversation: summary
        ? enrichConversationWithContact(
            summary,
            new Map(contacts.map((c) => [c.wa, c] as const)),
            caller.role === 'admin',
          )
        : null,
    });
  });

  app.get('/api/chat/conversations/:id/messages', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const page = await storeRepo.listChatMessages(
      conversation.id,
      { role: caller.role, ref: caller.ref },
      {
        beforeId: typeof req.query.before === 'string' ? req.query.before : null,
        limit: parseLimit(req.query.limit, 30),
      },
    );
    if (!page) return notFound(res, 'Percakapan tidak ditemukan.');
    if (caller.role === 'admin') {
      const env = getEnv();
      if (env.waProvider === 'gowa' && env.waConfigured) {
        void subscribeGowaPresence(conversation.customer_wa).catch(() => false);
      }
    }
    const [contactRows, stickerAudios] = await Promise.all([
      caller.role === 'admin'
        ? storeRepo.listWaContacts(conversation.customer_wa, 5).catch(() => [])
        : Promise.resolve([]),
      storeRepo.listWaStickerAudioMetaByConversation(conversation.id).catch(() => []),
    ]);
    const enrichedConv = enrichConversationWithContact(
      page.conversation,
      new Map(contactRows.map((c) => [c.wa, c] as const)),
      caller.role === 'admin',
    );
    res.set('cache-control', 'no-store');
    res.json({
      ...page,
      conversation: enrichedConv,
      messages: enrichMessagesWithStickerAudio(page.messages, conversation.customer_wa, stickerAudios),
      viewer: { role: caller.role, name: await displayNameFor(caller) },
    });
  });

  app.post('/api/chat/conversations/:id/messages', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    if (conversation.status === 'closed') {
      return badRequest(res, 'Percakapan ini sudah ditutup. Hubungi studio lewat WhatsApp.');
    }
    const body = normalizeMessageBody(req.body?.body);
    const attachmentCode = String(req.body?.attachmentCode ?? '').trim();
    if (attachmentCode && !ATTACHMENT_CODE_PATTERN.test(attachmentCode)) {
      return badRequest(res, 'Kode lampiran tidak valid.');
    }
    // Pesan boleh hanya berisi lampiran — body kosong hanya ditolak bila
    // tidak ada lampiran sama sekali.
    const bodyError = attachmentCode ? null : messageBodyError(body);
    if (bodyError) return badRequest(res, bodyError);
    const rawClientId = String(req.body?.clientMessageId ?? '').trim();
    if (rawClientId && !/^[A-Za-z0-9_-]{8,80}$/.test(rawClientId)) {
      return badRequest(res, 'ID pesan klien tidak valid.');
    }
    const clientMessageId = rawClientId.slice(0, MAX_CLIENT_MESSAGE_ID) || null;

    // KEPEMILIKAN LAMPIRAN: pesan melekat pada percakapan, jadi kewenangan
    // mengirim sudah dicek lewat ownedConversation. Yang tersisa: berkasnya
    // milik pemanggil. Pelanggan hanya boleh melampirkan berkas milik
    // nomornya sendiri; admin dipercaya untuk berkas apa pun (upload admin
    // maupun berkas pelanggan yang sudah dikirim ke percakapan).
    let attachment: { code: string; name: string; mime: string; size: number } | null = null;
    if (attachmentCode) {
      const upload = await storeRepo.getUploadByCode(attachmentCode);
      if (!upload) return notFound(res, 'Berkas lampiran tidak ditemukan.');
      if (
        caller.role === 'customer' &&
        normalizeWA(String(upload.owner_wa ?? '')) !== caller.ref
      ) {
        return forbidden(res, 'Lampiran hanya boleh berkas milik nomor WhatsApp Anda.');
      }
      attachment = {
        code: upload.code,
        name: upload.file_name,
        mime: upload.mime,
        size: upload.size,
      };
    }

    const senderName = await displayNameFor(caller);
    const result = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: caller.role === 'admin' ? 'studio' : 'customer',
      senderName,
      body,
      clientMessageId,
      attachment,
    });

    if (result.created) {
      const messageText =
        body || (attachment ? `Lampiran: ${attachment.name}` : '');
      const recipient: ChatCaller =
        caller.role === 'admin'
          ? {
              role: 'customer',
              ref: conversation.customer_wa,
              actor: conversation.customer_wa,
              isAdmin: false,
            }
          : { role: 'admin', ref: 'studio', actor: 'studio', isAdmin: true };
      const prefs = await storeRepo
        .getNotificationPreferences(recipient.role, recipient.ref)
        .catch(() => ({ in_app_enabled: true, push_enabled: true }));
      if (prefs.in_app_enabled) {
        await storeRepo
          .createNotification({
            recipientType: recipient.role,
            recipientRef: recipient.ref,
            kind: 'chat',
            title:
              caller.role === 'admin'
                ? 'Pesan baru dari in.torma'
                : `Pesan baru dari ${conversation.customer_name || 'pelanggan'}`,
            body: messageSnippet(messageText, 180),
            resourceType: 'chat',
            resourceId: conversation.id,
            dedupeKey: `chat:${result.message.id}:${recipient.role}:${recipient.ref}`,
          })
          .catch(logger.swallow(null, { msg: 'createNotification failed (chat)' }));
      }
      await sendChatPush(conversation, recipient, senderName, messageText).catch(
        logger.swallow(undefined, { msg: 'sendChatPush failed' }),
      );

      // Teruskan balasan langsung ke WhatsApp agar percakapan web <-> WA sinkron dua arah.
      const env = getEnv();
      if (env.waConfigured) {
        if (caller.role === 'admin') {
          const r = await sendWhatsAppMessage(conversation.customer_wa, messageText);
          if (r.ok && r.messageId) {
            // Simpan wa_message_id agar echo webhook is_from_me tidak membuat duplikat pesan
            // dan receipt centang biru dari GoWA langsung menempel pada pesan ini.
            await storeRepo
              .upsertMessageMeta({
                messageId: result.message.id,
                conversationId: conversation.id,
                waMessageId: r.messageId,
                receiptStatus: 'sent',
              })
              .catch(() => undefined);
          }
          await storeRepo
            .markChatConversationRead(conversation.id, { role: 'admin', ref: 'studio' })
            .catch(() => undefined);
          await storeRepo
            .markChatNotificationsRead(conversation.id, 'admin', 'studio')
            .catch(() => undefined);
          await storeRepo
            .enqueueWaOutbox(
              conversation.customer_wa,
              messageText,
              `chat-admin-${conversation.id}-${result.message.id}`,
              r.ok,
              r.error,
            )
            .catch(logger.swallow(undefined, { msg: 'enqueueWaOutbox failed (chat admin)' }));
        } else if (env.adminWaNumber && env.adminWaNumber !== conversation.customer_wa) {
          const snippet = messageSnippet(messageText, 260);
          const adminMsg = `Pesan baru dari ${conversation.customer_name || 'Pelanggan'} (+${conversation.customer_wa}):\n"${snippet}"\n\nBalas di: ${env.siteUrl}/admin/pesan?chat=${conversation.id}`;
          const r = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
          await storeRepo
            .enqueueWaOutbox(
              env.adminWaNumber,
              adminMsg,
              `chat-cust-${conversation.id}-${result.message.id}`,
              r.ok,
              r.error,
            )
            .catch(logger.swallow(undefined, { msg: 'enqueueWaOutbox failed (chat customer)' }));
        }
      }
    }

    res.status(201).json({
      message: withAttachmentUrl(result.message),
      created: result.created,
    });
  });

  app.post('/api/chat/conversations/:id/read', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const marked = await storeRepo.markChatConversationRead(conversation.id, {
      role: caller.role,
      ref: caller.ref,
    });
    await storeRepo
      .markChatNotificationsRead(conversation.id, caller.role, caller.ref)
      .catch(logger.swallow(0, { msg: 'markChatNotificationsRead failed' }));
    await storeRepo
      .markCustomerOrderMessagesRead(
        conversation.customer_wa,
        caller.role === 'admin' ? 'studio' : 'customer',
      )
      .catch(logger.swallow(0, { msg: 'markCustomerOrderMessagesRead failed' }));
    if (caller.role === 'admin') {
      const env = getEnv();
      if (env.waProvider === 'gowa' && env.waConfigured) {
        void markGowaChatRead(conversation.customer_wa, true).catch(() => false);
      }
    }
    res.json({ ok: true, marked });
  });

  // Manajemen obrolan ala WhatsApp Web: arsip, bisu, semat, penugasan, belum dibaca manual, favorit, label.
  app.post('/api/chat/conversations/:id/meta', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat mengatur obrolan.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: {
      archived?: boolean;
      mutedUntil?: string | null;
      pinned?: boolean;
      assignedTo?: string;
      manualUnread?: boolean;
      favorite?: boolean;
      listLabel?: string;
    } = {};
    if (typeof body.archived === 'boolean') patch.archived = body.archived;
    if (body.mutedUntil === null || typeof body.mutedUntil === 'string') {
      patch.mutedUntil = body.mutedUntil;
    }
    if (typeof body.pinned === 'boolean') patch.pinned = body.pinned;
    if (typeof body.assignedTo === 'string') patch.assignedTo = body.assignedTo;
    if (typeof body.manualUnread === 'boolean') patch.manualUnread = body.manualUnread;
    if (typeof body.favorite === 'boolean') patch.favorite = body.favorite;
    if (typeof body.listLabel === 'string') patch.listLabel = body.listLabel;

    const meta = await storeRepo.upsertWaChatMeta(conversation.id, patch);
    if (patch.manualUnread === false) {
      await storeRepo.markChatConversationRead(conversation.id, { role: 'admin', ref: 'studio' });
    }
    const env = getEnv();
    if (env.waProvider === 'gowa' && env.waConfigured) {
      if (typeof patch.archived === 'boolean') {
        void archiveGowaChat(conversation.customer_wa, patch.archived).catch(() => false);
      }
      if (patch.mutedUntil !== undefined) {
        const muted = Boolean(patch.mutedUntil && new Date(patch.mutedUntil).getTime() > Date.now());
        void muteGowaChat(conversation.customer_wa, muted).catch(() => false);
      }
      if (typeof patch.pinned === 'boolean') {
        void pinGowaChat(conversation.customer_wa, patch.pinned).catch(() => false);
      }
      if (typeof patch.manualUnread === 'boolean') {
        void markGowaChatRead(conversation.customer_wa, !patch.manualUnread).catch(() => false);
      }
    }
    res.json({ ok: true, meta });
  });

  // Bersihkan seluruh isi pesan dalam obrolan tanpa menghapus kontak/percakapan.
  app.post('/api/chat/conversations/:id/clear', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat membersihkan obrolan.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const deleted = await storeRepo.clearChatMessages(conversation.id);
    res.json({ ok: true, deleted });
  });

  // Hapus obrolan dari daftar inbox.
  app.delete('/api/chat/conversations/:id', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat menghapus obrolan.');
    }
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    await storeRepo.deleteChatConversation(conversation.id);
    res.json({ ok: true });
  });

  // Kejadian baru untuk polling ringan saat tab aktif. Realtime terkelola
  // (Ably) belum diaktifkan karena belum ada kredensial yang dapat diuji.
  app.get('/api/chat/capabilities', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller || caller.role !== 'admin') {
      return unauthorized(res, 'Hanya admin studio yang dapat melihat kapabilitas inbox.');
    }
    const report = await buildMessagingCapabilities();
    res.set('cache-control', 'no-store');
    res.json(report);
  });

  app.get('/api/chat/conversations/:id/updates', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const conversation = await ownedConversation(caller, String(req.params.id));
    if (!conversation) return notFound(res, 'Percakapan tidak ditemukan.');
    const page = await storeRepo.listChatMessages(
      conversation.id,
      { role: caller.role, ref: caller.ref },
      { limit: 30 },
    );
    const [contactRows, stickerAudios] = await Promise.all([
      caller.role === 'admin'
        ? storeRepo.listWaContacts(conversation.customer_wa, 5).catch(() => [])
        : Promise.resolve([]),
      storeRepo.listWaStickerAudioMetaByConversation(conversation.id).catch(() => []),
    ]);
    const baseConv = page?.conversation ?? { ...conversation, unread_count: 0, last_message: '', last_sender: null };
    res.set('cache-control', 'no-store');
    res.json({
      conversation: enrichConversationWithContact(
        baseConv,
        new Map(contactRows.map((c) => [c.wa, c] as const)),
        caller.role === 'admin',
      ),
      messages: enrichMessagesWithStickerAudio(page?.messages ?? [], conversation.customer_wa, stickerAudios),
    });
  });
}

