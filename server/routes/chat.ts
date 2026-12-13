/**
 * Percakapan umum pelanggan <-> studio.
 *
 * Semua route memeriksa identitas di server. Pelanggan hanya dapat membuka
 * percakapan dengan nomor WA miliknya; admin harus membawa bearer token valid.
 */
import express from 'express';
import { normalizeWA } from '../../src/lib/format';
import { messageBodyError, messageSnippet, normalizeMessageBody } from '../../src/lib/messages';
import { deliverPush } from '../gateways/push';
import { isConversationId, resolveChatCaller, type ChatCaller } from '../lib/chat-auth';
import { badRequest, forbidden, notFound, unauthorized } from '../lib/responses';
import { writeLimiter } from '../lib/rate-limit';
import { logger } from '../logger';
import { storeRepo, type ChatConversationRecord } from '../store';

const MAX_CLIENT_MESSAGE_ID = 80;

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
    const bodyError = messageBodyError(body);
    if (bodyError) return badRequest(res, bodyError);
    const rawClientId = String(req.body?.clientMessageId ?? '').trim();
    if (rawClientId && !/^[A-Za-z0-9_-]{8,80}$/.test(rawClientId)) {
      return badRequest(res, 'ID pesan klien tidak valid.');
    }
    const clientMessageId = rawClientId.slice(0, MAX_CLIENT_MESSAGE_ID) || null;
    const senderName = await displayNameFor(caller);
    const result = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: caller.role === 'admin' ? 'studio' : 'customer',
      senderName,
      body,
      clientMessageId,
    });

    if (result.created) {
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
            body: messageSnippet(body, 180),
            resourceType: 'chat',
            resourceId: conversation.id,
            dedupeKey: `chat:${result.message.id}:${recipient.role}:${recipient.ref}`,
          })
          .catch(logger.swallow(null, { msg: 'createNotification failed (chat)' }));
      }
      await sendChatPush(conversation, recipient, senderName, body).catch(
        logger.swallow(undefined, { msg: 'sendChatPush failed' }),
      );
    }

    res.status(201).json({
      message: result.message,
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
      messages: page?.messages ?? [],
    });
  });
}

