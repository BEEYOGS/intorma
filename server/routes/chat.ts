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
import { sendWhatsAppMessage } from '../gateways/whatsapp';
import { isConversationId, resolveChatCaller, type ChatCaller } from '../lib/chat-auth';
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
function withAttachmentUrl<T extends ChatMessageRecord>(message: T): T {
  if (!message.attachment) return message;
  return {
    ...message,
    attachment: {
      ...message.attachment,
      url: `/api/upload/${message.attachment.code}?t=${uploadFileAccessToken(message.attachment.code)}`,
    },
  };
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
  if (caller.role === 'admin') return caller.actor ? `Studio Â· ${caller.actor}` : 'Studio in.torma';
  const profile = await storeRepo.getCustomerProfile(caller.ref).catch(() => null);
  return profile?.name || 'Pelanggan';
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

export function mountChatRoutes(app: express.Express): void {
  app.get('/api/chat/conversations', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    await storeRepo
      .syncOrderMessagesToChat(caller.role === 'customer' ? { wa: caller.ref } : undefined)
      .catch(logger.swallow(0, { msg: 'syncOrderMessagesToChat failed (list conversations)' }));
    const conversations = await storeRepo.listChatConversations({
      role: caller.role,
      ref: caller.ref,
    });
    res.set('cache-control', 'no-store');
    res.json({ conversations });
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

  // Pelanggan membuat percakapan untuk dirinya sendiri; admin boleh memilih WA
  // yang sudah memiliki profil/pesanan.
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
    if (!profile) {
      return notFound(res, 'Pelanggan dengan nomor ini belum memiliki pesanan.');
    }
    const conversation = await storeRepo.getOrCreateChatConversation({
      customerWa: requestedWa,
      customerName: profile.name || 'Pelanggan',
      subject: String(req.body?.subject ?? '').slice(0, 120),
    });
    res.status(201).json({ conversation });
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
    res.set('cache-control', 'no-store');
    res.json({ conversation: summary });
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
    res.set('cache-control', 'no-store');
    res.json({
      ...page,
      messages: page.messages.map(withAttachmentUrl),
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
    res.json({ ok: true, marked });
  });

  // Kejadian baru untuk polling ringan saat tab aktif. Realtime terkelola
  // (Ably) belum diaktifkan karena belum ada kredensial yang dapat diuji.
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
    res.set('cache-control', 'no-store');
    res.json({
      conversation: page?.conversation ?? { ...conversation, unread_count: 0, last_message: '', last_sender: null },
      messages: (page?.messages ?? []).map(withAttachmentUrl),
    });
  });
}

