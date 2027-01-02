/**
 * WhatsApp webhook handler + scheduled reminders cron.
 * - GET/POST /api/wa/webhook[/:secret] — callback dari GoWA / Fonnte / Meta Cloud / OpenWA
 * - GET/POST /api/cron/reminders — trigger pengingat jatuh tempo & belum bayar
 */
import express from 'express';
import { z } from 'zod';
import { getEnv } from '../env';
import { storeRepo } from '../store';
import { logger } from '../logger';
import { drainQuietQueue } from '../gateways/quiet-queue';
import { formatStudioWhatsAppStatusUpdate } from '../../src/lib/gateway-config';
import { normalizeWA } from '../../src/lib/format';
import { messageSnippet } from '../../src/lib/messages';
import {
  cleanWaDisplayName,
  defaultFilenameForWaMedia,
  fetchGowaChats,
  fetchGowaUserInfo,
  isPlaceholderCustomerName,
  lookupWhatsAppStatus,
  mimeFromWaMediaType,
  normalizeWaReceiptType,
  parseWaPeerNumber,
  sendWhatsAppMessage,
  verifyGowaWebhookSignature,
  verifyMetaSignature,
  verifyWebhookSecret,
  waStatusMediaAccessToken,
} from '../gateways/whatsapp';
import { bloodWaNameUpdateCode } from '../lib/blood-wasm';
import { checkAdminPermission } from '../lib/middleware';
import { webhookLimiter, writeLimiter } from '../lib/rate-limit';

export interface ParsedWaWebhookMessage {
  wa: string;
  senderName: string;
  text: string;
  messageId: string | null;
  isFromMe: boolean;
  provider: 'gowa' | 'cloud' | 'fonnte' | 'openwa';
  timestamp?: string | null;
  viewOnce?: boolean;
  viewOnceKind?: 'image' | 'video' | 'audio' | 'media';
  forwarded?: boolean;
  media?: {
    kind: string;
    name: string;
    mime: string;
    size: number;
  } | null;
}

function viewOnceLabel(kind: 'image' | 'video' | 'audio' | 'media'): string {
  if (kind === 'image') return '[Foto sekali lihat]';
  if (kind === 'video') return '[Video sekali lihat]';
  if (kind === 'audio') return '[Pesan suara sekali lihat]';
  return '[Media sekali lihat]';
}

function withViewOncePrefix(
  kind: 'image' | 'video' | 'audio' | 'media',
  caption: string,
): string {
  const label = viewOnceLabel(kind);
  const cleanCaption = caption.trim();
  if (!cleanCaption) return label;
  if (/^\[(foto|video|pesan suara|media) sekali lihat\]/i.test(cleanCaption)) {
    return cleanCaption;
  }
  return `${label}\n${cleanCaption}`;
}

function unwrapWaProtoMessage(root: unknown): {
  inner: Record<string, any> | null;
  sawViewOnce: boolean;
} {
  let current = root && typeof root === 'object' ? (root as Record<string, any>) : null;
  let sawViewOnce = false;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (current.viewOnceMessage?.message && typeof current.viewOnceMessage.message === 'object') {
      sawViewOnce = true;
      current = current.viewOnceMessage.message as Record<string, any>;
      continue;
    }
    if (current.viewOnceMessageV2?.message && typeof current.viewOnceMessageV2.message === 'object') {
      sawViewOnce = true;
      current = current.viewOnceMessageV2.message as Record<string, any>;
      continue;
    }
    if (
      current.viewOnceMessageV2Extension?.message &&
      typeof current.viewOnceMessageV2Extension.message === 'object'
    ) {
      sawViewOnce = true;
      current = current.viewOnceMessageV2Extension.message as Record<string, any>;
      continue;
    }
    if (current.ephemeralMessage?.message && typeof current.ephemeralMessage.message === 'object') {
      current = current.ephemeralMessage.message as Record<string, any>;
      continue;
    }
    if (
      current.documentWithCaptionMessage?.message &&
      typeof current.documentWithCaptionMessage.message === 'object'
    ) {
      current = current.documentWithCaptionMessage.message as Record<string, any>;
      continue;
    }
    if (current.editedMessage?.message && typeof current.editedMessage.message === 'object') {
      current = current.editedMessage.message as Record<string, any>;
      continue;
    }
    break;
  }
  if (
    current &&
    (current.imageMessage?.viewOnce ||
      current.videoMessage?.viewOnce ||
      current.audioMessage?.viewOnce)
  ) {
    sawViewOnce = true;
  }
  return { inner: current, sawViewOnce };
}

function viewOnceFilename(kind: 'image' | 'video' | 'audio' | 'media', rawName?: unknown): string {
  const base = defaultFilenameForWaMedia(
    kind === 'media' ? 'image' : kind,
    rawName,
  );
  return /^sekali[-_ ]?lihat/i.test(base) ? base : `sekali-lihat-${base}`;
}

function normalizeWaJid(raw: unknown): string {
  return parseWaPeerNumber(raw);
}

function parseWebhookTimestamp(raw: unknown): string | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const str = String(raw).trim();
  if (!str) return null;
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    const ms = n > 1e12 ? n : n * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Ekstrak pesan 1:1 dari format webhook GoWA v10, Meta Cloud, Fonnte, atau OpenWA.
 * Mengembalikan `null` untuk event non-pesan, grup, status broadcast, atau pesan kosong.
 */
export function parseIncomingWaWebhook(body: unknown): ParsedWaWebhookMessage | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, any>;

  // 1. Meta WhatsApp Cloud API
  if (b.object === 'whatsapp_business_account') {
    const value = b.entry?.[0]?.changes?.[0]?.value;
    const msg = value?.messages?.[0];
    if (!msg) return null;
    const wa = normalizeWaJid(msg.from);
    if (!wa) return null;
    const rawText = String(
      msg.text?.body ??
        msg.button?.text ??
        msg.interactive?.button_reply?.title ??
        msg.image?.caption ??
        msg.video?.caption ??
        msg.document?.caption ??
        '',
    ).trim();
    const isMetaViewOnce = Boolean(
      msg.view_once ||
        msg.viewOnce ||
        msg.image?.view_once ||
        msg.video?.view_once ||
        msg.audio?.view_once ||
        String(msg.type ?? '').toLowerCase().includes('view_once'),
    );
    const metaViewOnceKind: 'image' | 'video' | 'audio' | 'media' = msg.video
      ? 'video'
      : msg.audio
        ? 'audio'
        : msg.image
          ? 'image'
          : 'media';
    const fallbackMedia = isMetaViewOnce
      ? viewOnceLabel(metaViewOnceKind)
      : msg.image
        ? '[Gambar WhatsApp]'
        : msg.document
          ? `[Dokumen WhatsApp${msg.document.filename ? `: ${String(msg.document.filename).slice(0, 80)}` : ''}]`
          : msg.video
            ? '[Video WhatsApp]'
            : msg.audio
              ? '[Pesan suara WhatsApp]'
              : msg.type === 'unsupported'
                ? '[Pesan WhatsApp tidak didukung oleh Cloud API]'
                : '';
    const isMetaForwarded = Boolean(msg.context?.forwarded);
    const text = isMetaViewOnce ? withViewOncePrefix(metaViewOnceKind, rawText) : rawText || fallbackMedia;
    if (!text) return null;
    return {
      wa,
      senderName: String(value?.contacts?.[0]?.profile?.name ?? '').trim().slice(0, 80),
      text,
      messageId: msg.id ? String(msg.id).trim() : null,
      isFromMe: false,
      provider: 'cloud',
      ...(isMetaViewOnce ? { viewOnce: true, viewOnceKind: metaViewOnceKind } : {}),
      ...(isMetaForwarded ? { forwarded: true } : {}),
    };
  }

  // 2. GoWA v10 ({ event: 'message', payload: { id, chat_id, from, from_name, is_from_me, body, view_once } })
  const event = String(b.event ?? '').trim().toLowerCase();
  if (event && event !== 'message' && event !== 'messages.upsert' && event !== 'message.created') {
    return null;
  }
  if (b.payload && typeof b.payload === 'object') {
    const p = b.payload as Record<string, any>;
    const isFromMe = Boolean(p.is_from_me ?? p.fromMe ?? p.from_me);
    const peerRaw = isFromMe
      ? p.chat_id ?? p.to ?? p.from
      : p.from ?? p.chat_id ?? p.sender;
    const wa = normalizeWaJid(peerRaw);
    if (!wa) return null;
    const protoFromMessage = unwrapWaProtoMessage(p.message);
    const protoFromRaw = unwrapWaProtoMessage(p.raw?.message ?? p.raw);
    const protoInner = protoFromMessage.inner ?? protoFromRaw.inner;
    const mediaInfo = p.media_info && typeof p.media_info === 'object' ? (p.media_info as Record<string, any>) : null;
    const rawMediaType = typeof p.media_type === 'string' ? String(p.media_type).trim().toLowerCase() : '';
    const imageObj = p.image && typeof p.image === 'object' ? (p.image as Record<string, any>) : null;
    const videoObj = p.video && typeof p.video === 'object' ? (p.video as Record<string, any>) : null;
    const audioObj = p.audio && typeof p.audio === 'object' ? (p.audio as Record<string, any>) : null;
    const isViewOnce = Boolean(
      p.view_once ||
        p.viewOnce ||
        p.is_view_once ||
        p.isViewOnce ||
        p.view_once_image ||
        p.view_once_video ||
        p.view_once_audio ||
        imageObj?.view_once ||
        imageObj?.viewOnce ||
        videoObj?.view_once ||
        videoObj?.viewOnce ||
        audioObj?.view_once ||
        audioObj?.viewOnce ||
        mediaInfo?.view_once ||
        mediaInfo?.is_view_once ||
        mediaInfo?.viewOnce ||
        rawMediaType.includes('view_once') ||
        rawMediaType.includes('viewonce') ||
        protoFromMessage.sawViewOnce ||
        protoFromRaw.sawViewOnce,
    );
    const rawText = String(
      p.body ??
        p.text ??
        p.caption ??
        imageObj?.caption ??
        videoObj?.caption ??
        protoInner?.conversation ??
        protoInner?.extendedTextMessage?.text ??
        protoInner?.imageMessage?.caption ??
        protoInner?.videoMessage?.caption ??
        '',
    ).trim();
    const isAudioSticker = Boolean(
      p.audio_sticker ||
        p.audioSticker ||
        p.is_audio_sticker ||
        p.isAudioSticker ||
        p.sticker?.is_audio_sticker ||
        p.sticker?.audio ||
        mediaInfo?.is_audio_sticker ||
        mediaInfo?.audio_sticker ||
        (p.sticker && (p.audio || mediaInfo?.audio_url)) ||
        p.raw?.audioStickerMessage ||
        p.message?.audioStickerMessage ||
        rawMediaType === 'audio_sticker' ||
        rawMediaType === 'audiosticker',
    );
    const hasProtoImage = Boolean(protoInner?.imageMessage);
    const hasProtoVideo = Boolean(protoInner?.videoMessage);
    const hasProtoAudio = Boolean(protoInner?.audioMessage);
    const detectedMediaKind = isAudioSticker
      ? 'audio_sticker'
      : p.image || p.view_once_image || hasProtoImage
        ? 'image'
        : p.video || p.view_once_video || hasProtoVideo
          ? 'video'
          : p.audio || p.view_once_audio || hasProtoAudio
            ? 'audio'
            : p.document
              ? 'document'
              : p.sticker
                ? 'sticker'
                : typeof mediaInfo?.mime_type === 'string'
                  ? mediaInfo.mime_type.startsWith('image/')
                    ? 'image'
                    : mediaInfo.mime_type.startsWith('video/')
                      ? 'video'
                      : mediaInfo.mime_type.startsWith('audio/')
                        ? 'audio'
                        : 'document'
                  : rawMediaType.includes('video')
                    ? 'video'
                    : rawMediaType.includes('audio') || rawMediaType === 'ptt'
                      ? 'audio'
                      : rawMediaType.includes('image') || rawMediaType.includes('photo')
                        ? 'image'
                        : rawMediaType.includes('view_once') || rawMediaType.includes('viewonce')
                          ? ''
                          : rawMediaType;
    const viewOnceKind: 'image' | 'video' | 'audio' | 'media' =
      detectedMediaKind === 'video'
        ? 'video'
        : detectedMediaKind === 'audio' || detectedMediaKind === 'ptt'
          ? 'audio'
          : detectedMediaKind === 'image'
            ? 'image'
            : 'media';
    const fallbackMedia = isViewOnce
      ? viewOnceLabel(viewOnceKind)
      : detectedMediaKind === 'image'
        ? '[Gambar WhatsApp]'
        : detectedMediaKind === 'document'
          ? '[Dokumen WhatsApp]'
          : detectedMediaKind === 'video'
            ? '[Video WhatsApp]'
            : detectedMediaKind === 'audio' || detectedMediaKind === 'ptt'
              ? '[Pesan suara WhatsApp]'
              : detectedMediaKind === 'audio_sticker'
                ? '[Stiker suara WhatsApp]'
                : detectedMediaKind === 'sticker'
                  ? '[Stiker WhatsApp]'
                  : '';
    const text = isViewOnce ? withViewOncePrefix(viewOnceKind, rawText) : rawText || fallbackMedia;
    if (!text) return null;
    const hasDownloadableMediaHint = Boolean(
      isAudioSticker ||
        p.image ||
        p.video ||
        p.audio ||
        p.document ||
        p.sticker ||
        p.view_once_image ||
        p.view_once_video ||
        p.view_once_audio ||
        hasProtoImage ||
        hasProtoVideo ||
        hasProtoAudio ||
        mediaInfo?.mime_type ||
        (rawMediaType && !rawMediaType.startsWith('view_once') && rawMediaType !== 'viewonce'),
    );
    const effectiveMediaKind = detectedMediaKind || (isViewOnce && hasDownloadableMediaHint ? 'image' : '');
    const rawFilename = p.filename ?? mediaInfo?.filename ?? p.document?.filename;
    const mediaObj =
      effectiveMediaKind && hasDownloadableMediaHint
        ? {
            kind: effectiveMediaKind,
            name: isViewOnce
              ? viewOnceFilename(viewOnceKind, rawFilename)
              : defaultFilenameForWaMedia(effectiveMediaKind, rawFilename),
            mime:
              effectiveMediaKind === 'audio_sticker'
                ? 'image/webp'
                : typeof mediaInfo?.mime_type === 'string' && mediaInfo.mime_type
                  ? mediaInfo.mime_type
                  : mimeFromWaMediaType(effectiveMediaKind, rawFilename),
            size: Number(mediaInfo?.file_length ?? p.file_length ?? 0) || 0,
          }
        : null;
    const isForwarded = Boolean(
      p.is_forwarded ||
        p.forwarded ||
        p.isForwarded ||
        p.context_info?.is_forwarded ||
        p.context_info?.isForwarded ||
        p.contextInfo?.is_forwarded ||
        p.contextInfo?.isForwarded ||
        protoInner?.extendedTextMessage?.contextInfo?.isForwarded ||
        protoInner?.imageMessage?.contextInfo?.isForwarded ||
        protoInner?.videoMessage?.contextInfo?.isForwarded ||
        protoInner?.documentMessage?.contextInfo?.isForwarded ||
        protoInner?.audioMessage?.contextInfo?.isForwarded ||
        protoInner?.stickerMessage?.contextInfo?.isForwarded,
    );
    return {
      wa,
      senderName: cleanWaDisplayName(
        p.from_name ??
          p.push_name ??
          p.pushname ??
          p.notify_name ??
          p.sender_display_name ??
          p.contact_name,
      ),
      text,
      messageId: p.id ? String(p.id).trim() : null,
      isFromMe,
      provider: 'gowa',
      ...(parseWebhookTimestamp(p.timestamp) ? { timestamp: parseWebhookTimestamp(p.timestamp) } : {}),
      ...(isViewOnce ? { viewOnce: true, viewOnceKind } : {}),
      ...(isForwarded ? { forwarded: true } : {}),
      ...(mediaObj ? { media: mediaObj } : {}),
    };
  }

  // 3. OpenWA ({ data: { id, from, to, body, notifyName, fromMe } })
  if (b.data && typeof b.data === 'object') {
    const d = b.data as Record<string, any>;
    const isFromMe = Boolean(d.fromMe ?? d.isFromMe);
    const wa = normalizeWaJid(isFromMe ? d.to ?? d.chatId ?? d.from : d.from ?? d.chatId);
    if (!wa) return null;
    const text = String(d.body ?? d.text ?? '').trim();
    if (!text) return null;
    return {
      wa,
      senderName: String(d.notifyName ?? d.pushname ?? '').trim().slice(0, 80),
      text,
      messageId: d.id ? String(d.id).trim() : null,
      isFromMe,
      provider: 'openwa',
    };
  }

  // 4. Fonnte ({ sender, message, name, url })
  const wa = normalizeWaJid(b.sender);
  const rawText = String(b.message ?? '').trim();
  const text = rawText || (b.url ? '[Media WhatsApp]' : '');
  if (!wa || !text) return null;
  return {
    wa,
    senderName: String(b.name ?? '').trim().slice(0, 80),
    text,
    messageId: b.id ? String(b.id).trim() : null,
    isFromMe: false,
    provider: 'fonnte',
  };
}

export function mountWaRoutes(app: express.Express): void {
  // WhatsApp Webhook (GoWA / Fonnte / Meta Cloud / OpenWA)
  const handleWaWebhookGet = (req: express.Request, res: express.Response) => {
    const env = getEnv();
    const mode = String(req.query['hub.mode'] ?? '');
    const token = String(req.query['hub.verify_token'] ?? '');
    const challenge = String(req.query['hub.challenge'] ?? '');
    if (mode === 'subscribe' && env.metaWaVerifyToken && token === env.metaWaVerifyToken) {
      return res.status(200).send(challenge);
    }
    res.status(403).json({ ok: false });
  };

  const handleWaWebhookPost = async (req: express.Request, res: express.Response) => {
    const env = getEnv();
    const body = req.body ?? {};
    const rawBody = (req as express.Request & { rawBody?: string }).rawBody ?? JSON.stringify(body);
    const isCloud = Boolean(body && body.object === 'whatsapp_business_account');

    if (isCloud) {
      const sig = String(req.headers['x-hub-signature-256'] ?? '');
      if (!verifyMetaSignature(rawBody, sig)) {
        return res.status(401).json({ ok: false });
      }
    } else {
      const pathSecret = String(req.params.secret ?? '');
      const headerSecret = String(req.headers['x-webhook-secret'] ?? '');
      const gowaSig = String(req.headers['x-hub-signature-256'] ?? '');
      if (
        !verifyWebhookSecret(pathSecret, env.waWebhookSecret) &&
        !verifyWebhookSecret(headerSecret, env.waWebhookSecret) &&
        !verifyGowaWebhookSignature(rawBody, gowaSig)
      ) {
        return res.status(401).json({ ok: false });
      }
    }

    const rawEvent = String(body?.event ?? '').trim().toLowerCase();
    // Tangani receipt centang (sent/delivered/read) & presence (online/typing/last_seen) dari GoWA.
    if (!isCloud && body?.payload && typeof body.payload === 'object') {
      const p = body.payload as Record<string, any>;
      if (rawEvent === 'message.ack' || rawEvent === 'message.receipt') {
        const rawChatId = String(p.chat_id ?? '').trim().toLowerCase();
        const wa = normalizeWaJid(p.chat_id ?? p.from);
        const status = normalizeWaReceiptType(p.receipt_type ?? p.ack ?? p.status);
        const ids = Array.isArray(p.ids)
          ? p.ids.map((x: unknown) => String(x ?? '')).filter(Boolean)
          : p.id
            ? [String(p.id)]
            : [];
        const ts = parseWebhookTimestamp(body.timestamp ?? p.timestamp);
        if (rawChatId === 'status@broadcast' && ids.length > 0) {
          const viewerWa = normalizeWaJid(p.from ?? p.participant ?? p.sender);
          if (viewerWa) {
            const contact = await storeRepo.getWaContact(viewerWa).catch(() => null);
            const viewerName = cleanWaDisplayName(contact?.display_name || contact?.push_name);
            for (const sid of ids) {
              await storeRepo
                .recordWaStatusView(sid, { wa: viewerWa, name: viewerName, viewedAt: ts })
                .catch(logger.swallow(false, { msg: 'recordWaStatusView failed' }));
            }
          }
          return res.json({ ok: true, saved: false, statusAck: true });
        }
        if (status && (ids.length > 0 || wa)) {
          await storeRepo
            .applyWaReceipt(wa, ids, status, ts)
            .catch(logger.swallow(0, { msg: 'applyWaReceipt failed' }));
        }
        return res.json({ ok: true, saved: false, ack: status || null });
      }
      // Tangkap Snap / Status masuk dari status@broadcast jika server GoWA meneruskannya.
      if (
        (rawEvent === 'message' || rawEvent === 'messages.upsert' || rawEvent === 'message.created') &&
        (String(p.chat_id ?? '').trim().toLowerCase() === 'status@broadcast' ||
          String(p.to ?? '').trim().toLowerCase() === 'status@broadcast')
      ) {
        const statusId = String(p.id ?? '').trim().slice(0, 120);
        const authorWa = normalizeWaJid(p.from ?? p.participant ?? p.sender);
        const isOwn = Boolean(p.is_from_me ?? p.fromMe ?? p.from_me);
        if (statusId && (authorWa || isOwn)) {
          const mediaInfo = p.media_info && typeof p.media_info === 'object' ? (p.media_info as Record<string, any>) : null;
          const kind: 'text' | 'image' | 'video' | 'audio' = p.image
            ? 'image'
            : p.video
              ? 'video'
              : p.audio
                ? 'audio'
                : typeof mediaInfo?.mime_type === 'string'
                  ? mediaInfo.mime_type.startsWith('image/')
                    ? 'image'
                    : mediaInfo.mime_type.startsWith('video/')
                      ? 'video'
                      : mediaInfo.mime_type.startsWith('audio/')
                        ? 'audio'
                        : 'text'
                  : 'text';
          const text = String(p.body ?? p.caption ?? p.text ?? '').trim();
          const savedContact = authorWa ? await storeRepo.getWaContact(authorWa).catch(() => null) : null;
          const authorName =
            cleanWaDisplayName(savedContact?.display_name) ||
            cleanWaDisplayName(p.from_name ?? p.push_name ?? p.pushname) ||
            (isOwn ? 'Studio in.torma' : authorWa ? `+${authorWa}` : 'Kontak WA');
          const mediaUrl =
            kind !== 'text'
              ? `/api/chat/wa/status-media/${encodeURIComponent(statusId)}?t=${waStatusMediaAccessToken(statusId)}`
              : '';
          await storeRepo
            .upsertWaStatus({
              id: statusId,
              authorWa: isOwn ? '' : authorWa,
              authorName,
              isOwn,
              mediaKind: kind,
              body: text,
              mediaUrl,
              mediaMime:
                typeof mediaInfo?.mime_type === 'string' && mediaInfo.mime_type
                  ? mediaInfo.mime_type
                  : kind !== 'text'
                    ? mimeFromWaMediaType(kind, p.filename ?? mediaInfo?.filename)
                    : '',
              createdAt: parseWebhookTimestamp(p.timestamp ?? body.timestamp),
            })
            .catch(logger.swallow(undefined, { msg: 'upsertWaStatus failed' }));
          return res.json({ ok: true, saved: true, status: true });
        }
      }
      if (rawEvent === 'chat_presence' || rawEvent === 'presence') {
        const wa = normalizeWaJid(p.chat_id ?? p.from ?? p.jid);
        if (wa) {
          const rawState = String(p.state ?? '').trim().toLowerCase();
          const rawMedia = String(p.media ?? '').trim().toLowerCase();
          const state =
            rawState === 'composing'
              ? rawMedia === 'audio'
                ? 'recording'
                : 'composing'
              : rawState === 'paused'
                ? ''
                : rawState === 'available'
                  ? 'available'
                  : rawState === 'unavailable'
                    ? 'unavailable'
                    : '';
          const lastSeen = parseWebhookTimestamp(p.last_seen ?? (state === 'available' ? body.timestamp : null));
          await storeRepo
            .updateWaPresence(wa, state, lastSeen)
            .catch(logger.swallow(undefined, { msg: 'updateWaPresence failed' }));
        }
        return res.json({ ok: true, saved: false, presence: true });
      }
    }

    const parsed = parseIncomingWaWebhook(body);
    let saved = false;
    if (parsed) {
      try {
        const profile = await storeRepo.getCustomerProfile(parsed.wa).catch(() => null);
        const savedContact = await storeRepo.getWaContact(parsed.wa).catch(() => null);
        const webhookName = !parsed.isFromMe ? cleanWaDisplayName(parsed.senderName) : '';
        if (webhookName && parsed.provider === 'gowa') {
          await storeRepo
            .upsertWaContacts([
              {
                wa: parsed.wa,
                jid: `${parsed.wa}@s.whatsapp.net`,
                pushName: webhookName,
                displayName: webhookName,
              },
            ])
            .catch(() => undefined);
        }
        const existingConvName = cleanWaDisplayName(savedContact?.full_name) || cleanWaDisplayName(savedContact?.display_name);
        const candidateName =
          cleanWaDisplayName(profile?.name) || existingConvName || webhookName;
        const nameDecision = await bloodWaNameUpdateCode(
          isPlaceholderCustomerName(existingConvName),
          isPlaceholderCustomerName(candidateName),
        );
        let customerName = nameDecision.code === 0 ? existingConvName : candidateName;
        if (!customerName && parsed.provider === 'gowa' && env.waConfigured) {
          const info = await fetchGowaUserInfo(parsed.wa).catch(() => null);
          if (info?.name) {
            customerName = info.name;
            await storeRepo
              .upsertWaContacts([
                {
                  wa: parsed.wa,
                  jid: `${parsed.wa}@s.whatsapp.net`,
                  displayName: info.name,
                  businessName: info.verifiedName,
                },
              ])
              .catch(() => undefined);
          }
        }
        const conversation = await storeRepo.getOrCreateChatConversation({
          customerWa: parsed.wa,
          customerName,
          subject: 'WhatsApp',
        });
        const displaySender = customerName || `+${parsed.wa}`;
        const safeId = parsed.messageId
          ? `wa-${parsed.messageId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 72)}`
          : null;
        // Cegah duplikat pesan ketika balasan dashboard (UUID) ter-echo balik lewat webhook is_from_me GoWA.
        if (parsed.isFromMe && parsed.provider === 'gowa' && !parsed.media && !parsed.viewOnce) {
          const echoMatch = await storeRepo
            .findStudioMessageForWaEcho(
              conversation.id,
              parsed.messageId ?? '',
              parsed.text,
              parsed.timestamp,
            )
            .catch(() => null);
          if (echoMatch) {
            if (parsed.messageId && !echoMatch.wa_message_id) {
              await storeRepo
                .upsertMessageMeta({
                  messageId: echoMatch.id,
                  conversationId: conversation.id,
                  waMessageId: parsed.messageId,
                  receiptStatus: 'delivered',
                })
                .catch(() => undefined);
            }
            await storeRepo
              .markChatConversationRead(conversation.id, { role: 'admin', ref: 'studio' })
              .catch(() => undefined);
            return res.json({ ok: true, saved: false, deduplicated: true });
          }
        }
        const waMediaAttachment =
          parsed.media && parsed.messageId && parsed.provider === 'gowa'
            ? {
                code: `wamedia-${parsed.messageId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 56)}`,
                name: parsed.media.name,
                mime: parsed.media.mime,
                size: parsed.media.size,
              }
            : null;
        const created = await storeRepo.createChatMessage({
          conversationId: conversation.id,
          sender: parsed.isFromMe ? 'studio' : 'customer',
          senderName: parsed.isFromMe ? 'Studio (WhatsApp)' : displaySender,
          body: (() => {
            const baseBody = parsed.viewOnce
              ? parsed.text
              : waMediaAttachment && /^\[(Gambar|Video|Dokumen|Pesan suara|Stiker suara|Stiker) WhatsApp/.test(parsed.text)
                ? ''
                : parsed.text;
            if (!parsed.forwarded) return baseBody;
            return baseBody ? `[Diteruskan]\n${baseBody}` : '[Diteruskan]';
          })(),
          clientMessageId: safeId && safeId.length >= 8 ? safeId : null,
          createdAt: parsed.timestamp ?? null,
          attachment: waMediaAttachment,
        });
        saved = created.created;
        if (parsed.isFromMe) {
          // Balasan dari HP / WhatsApp (is_from_me) otomatis menandai obrolan sudah dibaca oleh studio.
          await storeRepo
            .markChatConversationRead(conversation.id, { role: 'admin', ref: 'studio' })
            .catch(() => undefined);
        } else {
          // Bila pelanggan mengirim balasan pada waktu T, berarti seluruh pesan studio <= T telah dibaca.
          await storeRepo
            .advanceCustomerReadAt(conversation.id, parsed.wa, parsed.timestamp ?? new Date().toISOString())
            .catch(() => undefined);
          if (created.created) {
            await storeRepo
              .upsertWaChatMeta(conversation.id, { manualUnread: false })
              .catch(() => undefined);
          }
          await storeRepo
            .updateWaPresence(parsed.wa, '', parsed.timestamp ?? new Date().toISOString())
            .catch(() => undefined);
        }

        if (!parsed.isFromMe && created.created) {
          const prefs = await storeRepo
            .getNotificationPreferences('admin', 'studio')
            .catch(() => ({ in_app_enabled: true, push_enabled: true }));
          if (prefs.in_app_enabled) {
            await storeRepo
              .createNotification({
                recipientType: 'admin',
                recipientRef: 'studio',
                kind: 'chat',
                title: `Pesan WhatsApp dari ${displaySender}`,
                body: messageSnippet(parsed.text, 180),
                resourceType: 'chat',
                resourceId: conversation.id,
                dedupeKey: `wa-chat:${created.message.id}:admin:studio`,
              })
              .catch(logger.swallow(null, { msg: 'createNotification failed (wa webhook)' }));
          }
        }
      } catch (err) {
        logger.warn('failed to persist incoming wa message', {
          provider: parsed.provider,
          error: err instanceof Error ? err.message.slice(0, 200) : 'unknown',
        });
      }

      if (!parsed.isFromMe) {
        const codeMatch = /\b(INT-\d{9,12})\b/i.exec(parsed.text);
        if (codeMatch) {
          const order = await storeRepo.getOrderByCode(codeMatch[1]);
          if (order) {
            const reply = formatStudioWhatsAppStatusUpdate({
              code: order.code,
              name: order.name,
              status: order.status,
              price: order.price,
              paid: order.paid,
              note: order.admin_note,
              trackUrl: `${env.siteUrl}/lacak/${order.code}`,
            });
            await sendWhatsAppMessage(parsed.wa, reply);
          }
        }
      }
    }

    res.json({ ok: true, saved });
  };

  app.get('/api/wa/webhook', handleWaWebhookGet);
  app.get('/api/wa/webhook/:secret', handleWaWebhookGet);
  app.post('/api/wa/webhook', webhookLimiter(), handleWaWebhookPost);
  app.post('/api/wa/webhook/:secret', webhookLimiter(), handleWaWebhookPost);

  // Scheduled Reminders Cron (/api/cron/reminders)
  const handleCronReminders = async (req: express.Request, res: express.Response) => {
    const env = getEnv();
    const auth = String(req.headers.authorization ?? '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const isLocal = req.hostname === 'localhost' || req.hostname === '127.0.0.1';
    if (!(env.allowLocalCron && isLocal)) {
      if (!env.cronSecret || !verifyWebhookSecret(token, env.cronSecret)) {
        return res.status(401).json({ ok: false, error: 'Unauthorized cron trigger.' });
      }
    }

    const settings = await storeRepo.getSettings();
    const orders = await storeRepo.getOrders();
    let reminded = 0;

    if (settings.reminderEnabled && env.waConfigured) {
      const soonCutoff = Date.now() + 48 * 60 * 60 * 1000;
      const candidates = orders
        .filter(
          (o) =>
            o.status !== 'selesai' &&
            o.status !== 'batal' &&
            ((o.deadline_at && new Date(o.deadline_at).getTime() <= soonCutoff) ||
              (o.price != null && !o.paid)),
        )
        .slice(0, 20);

      for (const order of candidates) {
        const msg = formatStudioWhatsAppStatusUpdate({
          code: order.code,
          name: order.name,
          status: order.status,
          price: order.price,
          paid: order.paid,
          trackUrl: `${env.siteUrl}/lacak/${order.code}`,
        });
        const r = await sendWhatsAppMessage(order.wa, msg);
        await storeRepo.enqueueWaOutbox(
          order.wa,
          msg,
          `cron-${new Date().toISOString().slice(0, 10)}-${order.code}`,
          r.ok,
          r.error,
        );
        if (r.ok) reminded += 1;
      }
    }

    await storeRepo.addAudit('cron', 'CRON_REMINDERS', 'scheduler', `Diproses ${reminded} pengingat WA.`);

    // Push yang tertahan jam tenang dikirim ulang di sini: cron berjalan tiap
    // hari, dan itu satu-satunya jadwal yang dijamin ada di produksi.
    const quiet = await drainQuietQueue();

    res.json({ ok: true, reminded, waConfigured: env.waConfigured, quiet });
  };

  app.get('/api/cron/reminders', handleCronReminders);
  app.post('/api/cron/reminders', handleCronReminders);

  // Admin GoWA live inbox & send (disamakan dengan app/api/admin/wa/gowa/* agar aktif di Vite/Express).
  const adminWaSendSchema = z.object({
    phone: z.string().min(6).max(32),
    message: z.string().min(1).max(3500),
  });

  app.get('/api/admin/wa/gowa/chats', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:all');
    if (!auth) return;
    const rawLimit = Number(req.query.limit ?? 20);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 20;
    const [status, list] = await Promise.all([
      lookupWhatsAppStatus(),
      fetchGowaChats(limit),
    ]);
    res.setHeader('cache-control', 'no-store');
    res.json({ status, ...list });
  });

  app.post('/api/admin/wa/gowa/send', writeLimiter(), async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:all');
    if (!auth) return;
    const parsed = adminWaSendSchema.safeParse(req.body ?? null);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Payload tidak valid.',
      });
    }
    const recipient = normalizeWA(parsed.data.phone);
    if (!recipient) {
      return res.status(400).json({ ok: false, error: 'Nomor WhatsApp tujuan tidak valid.' });
    }
    const result = await sendWhatsAppMessage(recipient, parsed.data.message.trim());
    await storeRepo
      .addAudit(auth.actor, 'WA_ADMIN_SEND', recipient, `${result.provider} · ${result.ok ? 'OK' : result.error ?? 'FAIL'}`)
      .catch(() => undefined);
    res.setHeader('cache-control', 'no-store');
    res.status(result.ok ? 200 : 502).json(result);
  });
}
