import crypto from 'node:crypto';
import { getEnv } from '../env';
import { normalizeWA } from '../../src/lib/format';

export interface WaSendResult {
  ok: boolean;
  provider: 'fonnte' | 'cloud' | 'openwa' | 'gowa';
  configured: boolean;
  status: number;
  messageId?: string;
  error?: string;
}

const PLACEHOLDER_NAMES = new Set([
  'pelanggan',
  'pelanggan wa',
  'tanpa nama',
  'unknown',
  'customer',
  'kontak wa',
]);

/**
 * Deteksi nama placeholder atau nomor mentah sehingga sinkronisasi WA tidak
 * pernah menimpa nama asli dengan label generik seperti "Pelanggan WA".
 */
export function isPlaceholderCustomerName(value: unknown): boolean {
  const clean = String(value ?? '').trim();
  if (!clean) return true;
  if (PLACEHOLDER_NAMES.has(clean.toLowerCase())) return true;
  // JID atau deretan angka/simbol telepon saja bukan nama kontak asli.
  if (/@(s\.whatsapp\.net|lid|g\.us|c\.us|newsletter)$/i.test(clean)) return true;
  if (/^[+\d\s\-().]+$/.test(clean)) return true;
  return false;
}

export function cleanWaDisplayName(value: unknown): string {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return isPlaceholderCustomerName(clean) ? '' : clean;
}

export function toWaJid(raw: string): string {
  const clean = String(raw ?? '').trim();
  if (clean.includes('@')) return clean;
  const wa = normalizeWA(clean);
  return wa ? `${wa}@s.whatsapp.net` : '';
}

export function parseWaPeerNumber(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  const lower = value.toLowerCase();
  if (
    lower.endsWith('@g.us') ||
    lower.endsWith('@newsletter') ||
    lower === 'status@broadcast'
  ) {
    return '';
  }
  const withoutDomain = value.split('@')[0] ?? value;
  const withoutDevice = withoutDomain.split(':')[0] ?? withoutDomain;
  return normalizeWA(withoutDevice);
}

/** Token HMAC same-origin untuk proxy foto profil WA (`<img src="/api/chat/wa/avatar/:wa?t=...">`). */
export function waAvatarAccessToken(wa: string): string {
  const env = getEnv();
  const clean = normalizeWA(wa);
  return crypto
    .createHmac('sha256', env.uploadSecret)
    .update(`wa-avatar.${clean}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyWaAvatarAccessToken(wa: string, token: unknown): boolean {
  const clean = normalizeWA(wa);
  const given = String(token ?? '').trim();
  if (!clean || !given) return false;
  const expected = waAvatarAccessToken(clean);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Token HMAC same-origin untuk proxy media WA (`/api/chat/wa/media/:wa/:msgId?t=...`). */
export function waMediaAccessToken(wa: string, waMessageId: string): string {
  const env = getEnv();
  const cleanWa = normalizeWA(wa);
  const cleanId = String(waMessageId ?? '').trim();
  return crypto
    .createHmac('sha256', env.uploadSecret)
    .update(`wa-media.${cleanWa}.${cleanId}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyWaMediaAccessToken(
  wa: string,
  waMessageId: string,
  token: unknown,
): boolean {
  const cleanWa = normalizeWA(wa);
  const cleanId = String(waMessageId ?? '').trim();
  const given = String(token ?? '').trim();
  if (!cleanWa || !cleanId || !given) return false;
  const expected = waMediaAccessToken(cleanWa, cleanId);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Token HMAC same-origin untuk proxy media Snap/Status WA (`status@broadcast`). */
export function waStatusMediaAccessToken(waMessageId: string): string {
  const env = getEnv();
  const cleanId = String(waMessageId ?? '').trim();
  return crypto
    .createHmac('sha256', env.uploadSecret)
    .update(`wa-status-media.${cleanId}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyWaStatusMediaAccessToken(
  waMessageId: string,
  token: unknown,
): boolean {
  const cleanId = String(waMessageId ?? '').trim();
  const given = String(token ?? '').trim();
  if (!cleanId || !given) return false;
  const expected = waStatusMediaAccessToken(cleanId);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Token HMAC same-origin untuk proxy audio stiker suara (`/api/chat/wa/sticker-audio/:messageId?t=...`). */
export function waStickerAudioAccessToken(messageId: string): string {
  const env = getEnv();
  const cleanId = String(messageId ?? '').trim();
  return crypto
    .createHmac('sha256', env.uploadSecret)
    .update(`wa-sticker-audio.${cleanId}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyWaStickerAudioAccessToken(
  messageId: string,
  token: unknown,
): boolean {
  const cleanId = String(messageId ?? '').trim();
  const given = String(token ?? '').trim();
  if (!cleanId || !given) return false;
  const expected = waStickerAudioAccessToken(cleanId);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface WebpStickerInspection {
  isWebp: boolean;
  isAnimated: boolean;
  hasExif: boolean;
  hasAudioMeta: boolean;
  stickerPackName: string;
  emojis: string[];
}

/**
 * Inspeksi chunk RIFF/WEBP stiker WhatsApp secara murni:
 * mendeteksi animasi (`ANIM`) serta metadata JSON EXIF WhatsApp (tag `0x5741`)
 * termasuk indikator stiker suara (`is-audio-sticker`, `audio-sha256`, `audio`, `sound`).
 */
export function inspectWebpStickerBuffer(buf: Buffer): WebpStickerInspection {
  const empty: WebpStickerInspection = {
    isWebp: false,
    isAnimated: false,
    hasExif: false,
    hasAudioMeta: false,
    stickerPackName: '',
    emojis: [],
  };
  if (!Buffer.isBuffer(buf) || buf.length < 12) return empty;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return empty;
  if (buf.subarray(8, 12).toString('ascii') !== 'WEBP') return empty;

  let isAnimated = false;
  let hasExif = false;
  let hasAudioMeta = false;
  let stickerPackName = '';
  let emojis: string[] = [];

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const fourCC = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(buf.length, dataStart + chunkSize);
    if (fourCC === 'ANIM') {
      isAnimated = true;
    } else if (fourCC === 'EXIF' && dataEnd > dataStart) {
      hasExif = true;
      const rawText = buf.subarray(dataStart, dataEnd).toString('utf8');
      const jsonStart = rawText.indexOf('{');
      const jsonEnd = rawText.lastIndexOf('}');
      if (jsonStart >= 0 && jsonEnd > jsonStart) {
        try {
          const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1)) as Record<string, unknown>;
          const keys = Object.keys(parsed).map((k) => k.toLowerCase());
          if (typeof parsed['sticker-pack-name'] === 'string') {
            stickerPackName = parsed['sticker-pack-name'].trim().slice(0, 80);
          }
          if (Array.isArray(parsed.emojis)) {
            emojis = parsed.emojis
              .filter((e): e is string => typeof e === 'string' && Boolean(e.trim()))
              .slice(0, 8);
          }
          if (
            keys.some((k) =>
              /audio[-_]?sha256|is[-_]?audio[-_]?sticker|has[-_]?audio|audio[-_]?sticker|audio[-_]?mime|audio[-_]?url|audio[-_]?duration|sound[-_]?sticker/.test(
                k,
              ),
            ) ||
            Boolean(parsed.audio && typeof parsed.audio === 'object') ||
            Boolean(parsed.sound && typeof parsed.sound === 'object')
          ) {
            hasAudioMeta = true;
          }
        } catch {
          if (/audio[-_]?sha256|is[-_]?audio[-_]?sticker|audio[-_]?sticker|sound[-_]?sticker/i.test(rawText)) {
            hasAudioMeta = true;
          }
        }
      }
    }
    const padded = chunkSize + (chunkSize % 2);
    if (offset + 8 + padded <= offset) break;
    offset += 8 + padded;
  }

  return {
    isWebp: true,
    isAnimated,
    hasExif,
    hasAudioMeta,
    stickerPackName,
    emojis,
  };
}

export function mimeFromWaMediaType(mediaType: unknown, filename?: unknown): string {
  const name = String(filename ?? '').toLowerCase();
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.gif')) return 'image/gif';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.mp4')) return 'video/mp4';
  if (name.endsWith('.webm')) return 'video/webm';
  if (name.endsWith('.mov')) return 'video/quicktime';
  if (name.endsWith('.ogg') || name.endsWith('.opus')) return 'audio/ogg';
  if (name.endsWith('.mp3')) return 'audio/mpeg';
  if (name.endsWith('.m4a')) return 'audio/mp4';
  if (name.endsWith('.pdf')) return 'application/pdf';
  const m = String(mediaType ?? '').trim().toLowerCase();
  if (m === 'image') return 'image/jpeg';
  if (m === 'sticker' || m === 'audio_sticker' || m === 'audiosticker') return 'image/webp';
  if (m === 'video') return 'video/mp4';
  if (m === 'audio' || m === 'ptt') return 'audio/ogg';
  if (m === 'document') return 'application/octet-stream';
  return 'application/octet-stream';
}

export function defaultFilenameForWaMedia(mediaType: unknown, existing?: unknown): string {
  const clean = String(existing ?? '').trim().slice(0, 140);
  if (clean) return clean;
  const m = String(mediaType ?? '').trim().toLowerCase();
  if (m === 'image') return 'gambar-wa.jpg';
  if (m === 'audio_sticker' || m === 'audiosticker') return 'stiker-suara-wa.webp';
  if (m === 'sticker') return 'stiker-wa.webp';
  if (m === 'video') return 'video-wa.mp4';
  if (m === 'audio' || m === 'ptt') return 'suara-wa.ogg';
  if (m === 'document') return 'dokumen-wa';
  return 'media-wa';
}

export interface WaStatusResult {
  configured: boolean;
  provider: 'fonnte' | 'cloud' | 'openwa' | 'gowa';
  reachable: boolean;
  sessionStatus: string | null;
  device: string | null;
  quota?: string;
  latencyMs: number;
  error?: string;
}

const FONNTE_BASE = 'https://api.fonnte.com';
const META_GRAPH_BASE = 'https://graph.facebook.com';
const MAX_LENGTH = 4000;

export async function sendWhatsAppMessage(to: string, message: string): Promise<WaSendResult> {
  const env = getEnv();
  const recipient = normalizeWA(to);
  if (!recipient || !message.trim()) {
    return {
      ok: false,
      provider: env.waProvider,
      configured: env.waConfigured,
      status: 0,
      error: 'Nomor tujuan atau pesan kosong.',
    };
  }

  if (!env.waConfigured) {
    return {
      ok: false,
      provider: env.waProvider,
      configured: false,
      status: 0,
      error: 'Gateway WhatsApp belum dikonfigurasi.',
    };
  }

  if (env.waProvider === 'fonnte') {
    try {
      const response = await fetch(`${FONNTE_BASE}/send`, {
        method: 'POST',
        headers: {
          Authorization: env.fonnteToken,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          target: recipient,
          message: message.slice(0, MAX_LENGTH),
          countryCode: '0',
          connectOnly: 'false',
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await response.json().catch(() => null)) as {
        status?: boolean;
        reason?: string;
        detail?: string;
      } | null;
      const ok = response.ok && data?.status === true;
      return {
        ok,
        provider: 'fonnte',
        configured: true,
        status: response.status,
        error: ok ? undefined : data?.reason || data?.detail || `HTTP ${response.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        provider: 'fonnte',
        configured: true,
        status: 0,
        error: err instanceof Error ? err.message : 'Gagal menghubungi Fonnte.',
      };
    }
  }

  if (env.waProvider === 'cloud') {
    try {
      const response = await fetch(
        `${META_GRAPH_BASE}/${env.metaWaVersion}/${env.metaWaPhoneId}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.metaWaToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: recipient,
            type: 'text',
            text: { body: message.slice(0, MAX_LENGTH), preview_url: false },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      return {
        ok: response.ok,
        provider: 'cloud',
        configured: true,
        status: response.status,
        error: response.ok ? undefined : data?.error?.message || `HTTP ${response.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        provider: 'cloud',
        configured: true,
        status: 0,
        error: err instanceof Error ? err.message : 'Gagal menghubungi Meta Cloud API.',
      };
    }
  }

  if (env.waProvider === 'gowa') {
    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (env.gowaUsername && env.gowaPassword) {
        headers.Authorization = 'Basic ' + Buffer.from(env.gowaUsername + ':' + env.gowaPassword).toString('base64');
      }
      if (env.gowaDeviceId) headers['X-Device-Id'] = env.gowaDeviceId;
      const response = await fetch(env.gowaBaseUrl + '/send/message', {
        method: 'POST',
        headers,
        body: JSON.stringify({ phone: recipient, message: message.slice(0, MAX_LENGTH) }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await response.json().catch(() => null)) as {
        code?: string;
        message?: string;
        results?: { message_id?: string };
      } | null;
      const ok = response.ok && (data?.code === 'SUCCESS' || data?.code === 'success' || response.status === 200);
      const messageId =
        typeof data?.results?.message_id === 'string' && data.results.message_id.trim()
          ? data.results.message_id.trim()
          : undefined;
      return {
        ok,
        provider: 'gowa',
        configured: true,
        status: response.status,
        messageId,
        error: ok ? undefined : data?.message || `HTTP ${response.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        provider: 'gowa',
        configured: true,
        status: 0,
        error: err instanceof Error ? err.message : 'Gagal menghubungi GoWA.',
      };
    }
  }

  // OpenWA self-hosted fallback
  try {
    const response = await fetch(
      `${env.openwaBaseUrl}/api/sessions/${encodeURIComponent(env.openwaSession)}/messages/send-text`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': env.openwaApiKey,
        },
        body: JSON.stringify({
          chatId: `${recipient}@c.us`,
          text: message.slice(0, MAX_LENGTH),
        }),
        signal: AbortSignal.timeout(12_000),
      },
    );
    return {
      ok: response.ok,
      provider: 'openwa',
      configured: true,
      status: response.status,
      error: response.ok ? undefined : `OpenWA HTTP ${response.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'openwa',
      configured: true,
      status: 0,
      error: err instanceof Error ? err.message : 'OpenWA tidak terjangkau.',
    };
  }
}

export async function lookupWhatsAppStatus(): Promise<WaStatusResult> {
  const env = getEnv();
  const startedAt = Date.now();

  if (!env.waConfigured) {
    return {
      configured: false,
      provider: env.waProvider,
      reachable: false,
      sessionStatus: null,
      device: null,
      latencyMs: 0,
      error:
        env.waProvider === 'fonnte'
          ? 'FONNTE_TOKEN belum diisi.'
          : env.waProvider === 'cloud'
            ? 'META_WA_TOKEN atau META_WA_PHONE_ID belum diisi.'
            : env.waProvider === 'gowa'
              ? 'GOWA_BASE_URL, GOWA_USERNAME, atau GOWA_PASSWORD belum diisi.'
              : 'OPENWA_BASE_URL atau OPENWA_API_KEY belum diisi.',
    };
  }

  if (env.waProvider === 'fonnte') {
    try {
      const response = await fetch(`${FONNTE_BASE}/device`, {
        method: 'POST',
        headers: { Authorization: env.fonnteToken },
        signal: AbortSignal.timeout(5000),
      });
      const device = (await response.json().catch(() => null)) as {
        status?: boolean;
        device?: string;
        device_status?: string;
        quota?: string;
        reason?: string;
      } | null;
      const connected = device?.device_status === 'connect';
      return {
        configured: true,
        provider: 'fonnte',
        reachable: response.ok,
        sessionStatus: connected ? 'ready' : device?.device_status ?? null,
        device: device?.device ?? 'fonnte',
        quota: device?.quota,
        latencyMs: Date.now() - startedAt,
        error: response.ok && device?.status ? undefined : device?.reason || undefined,
      };
    } catch (err) {
      return {
        configured: true,
        provider: 'fonnte',
        reachable: false,
        sessionStatus: null,
        device: 'fonnte',
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Fonnte tidak terjangkau.',
      };
    }
  }

  if (env.waProvider === 'cloud') {
    try {
      const response = await fetch(
        `${META_GRAPH_BASE}/${env.metaWaVersion}/${env.metaWaPhoneId}?fields=verified_name`,
        {
          headers: { Authorization: `Bearer ${env.metaWaToken}` },
          signal: AbortSignal.timeout(5000),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        verified_name?: string;
        error?: { message?: string };
      } | null;
      return {
        configured: true,
        provider: 'cloud',
        reachable: response.ok,
        sessionStatus: response.ok ? 'ready' : null,
        device: data?.verified_name ?? env.metaWaPhoneId,
        latencyMs: Date.now() - startedAt,
        error: response.ok ? undefined : data?.error?.message || `HTTP ${response.status}`,
      };
    } catch (err) {
      return {
        configured: true,
        provider: 'cloud',
        reachable: false,
        sessionStatus: null,
        device: env.metaWaPhoneId,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Meta Cloud tidak terjangkau.',
      };
    }
  }

  if (env.waProvider === 'gowa') {
    try {
      const headers = buildGowaHeaders(env);
      const deviceId = encodeURIComponent(env.gowaDeviceId || env.adminWaNumber);
      // GoWA v10+ multi-device endpoint
      const v10 = await fetch(`${env.gowaBaseUrl}/devices/${deviceId}/status`, {
        headers,
        signal: AbortSignal.timeout(6000),
      }).catch(() => null);
      if (v10?.ok) {
        const payload = (await v10.json().catch(() => null)) as {
          results?: { device_id?: string; is_connected?: boolean; is_logged_in?: boolean; jid?: string };
        } | null;
        const r = payload?.results;
        const ready = Boolean(r?.is_logged_in && r?.is_connected);
        return {
          configured: true,
          provider: 'gowa',
          reachable: true,
          sessionStatus: ready ? 'ready' : r?.is_logged_in ? 'connecting' : 'needs_qr',
          device: r?.jid || r?.device_id || env.gowaDeviceId || env.adminWaNumber,
          latencyMs: Date.now() - startedAt,
          error: ready ? undefined : 'Server GoWA aktif, menunggu tautan perangkat WhatsApp.',
        };
      }
      const response = await fetch(`${env.gowaBaseUrl}/app/devices`, {
        headers,
        signal: AbortSignal.timeout(6000),
      });
      if (response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          results?: Array<{ device?: string; jid?: string; name?: string }>;
        } | null;
        const devices = Array.isArray(payload?.results) ? payload!.results : [];
        const matched =
          devices.find((d) =>
            [d.device, d.jid, d.name].some((val) =>
              String(val ?? '').includes(env.gowaDeviceId || env.adminWaNumber),
            ),
          ) ?? devices[0];
        return {
          configured: true,
          provider: 'gowa',
          reachable: true,
          sessionStatus: matched ? 'ready' : 'needs_qr',
          device: matched?.device || matched?.jid || env.gowaDeviceId || env.adminWaNumber,
          latencyMs: Date.now() - startedAt,
          error: matched ? undefined : 'Server GoWA aktif, tetapi nomor belum login QR.',
        };
      }
      const fallback = await fetch(`${env.gowaBaseUrl}/health`, {
        headers,
        signal: AbortSignal.timeout(5000),
      });
      return {
        configured: true,
        provider: 'gowa',
        reachable: fallback.ok,
        sessionStatus: fallback.ok ? 'needs_qr' : null,
        device: env.gowaDeviceId || env.adminWaNumber,
        latencyMs: Date.now() - startedAt,
        error: fallback.ok ? 'Server GoWA aktif, cek tautan perangkat.' : `HTTP ${response.status}`,
      };
    } catch (err) {
      return {
        configured: true,
        provider: 'gowa',
        reachable: false,
        sessionStatus: null,
        device: env.gowaDeviceId || env.adminWaNumber,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'GoWA tidak terjangkau.',
      };
    }
  }

  try {
    const response = await fetch(
      `${env.openwaBaseUrl}/api/sessions?name=${encodeURIComponent(env.openwaSession)}`,
      {
        headers: { 'x-api-key': env.openwaApiKey },
        signal: AbortSignal.timeout(5000),
      },
    );
    const list = (await response.json().catch(() => [])) as Array<{
      id?: string;
      name?: string;
      status?: string;
    }>;
    const match = Array.isArray(list)
      ? list.find((row) => row.name === env.openwaSession || row.id === env.openwaSession)
      : undefined;
    return {
      configured: true,
      provider: 'openwa',
      reachable: response.ok,
      sessionStatus: match?.status ?? null,
      device: env.openwaSession,
      latencyMs: Date.now() - startedAt,
      error: response.ok ? undefined : `OpenWA HTTP ${response.status}`,
    };
  } catch (err) {
    return {
      configured: true,
      provider: 'openwa',
      reachable: false,
      sessionStatus: null,
      device: env.openwaSession,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'OpenWA tidak terjangkau.',
    };
  }
}

export function verifyWebhookSecret(given: string, expected: string): boolean {
  if (!given || !expected) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyMetaSignature(rawBody: string, signatureHeader: string): boolean {
  const env = getEnv();
  if (!env.metaWaAppSecret || !signatureHeader) return false;
  const expected = `sha256=${crypto.createHmac('sha256', env.metaWaAppSecret).update(rawBody).digest('hex')}`;
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function buildGowaHeaders(env: ReturnType<typeof getEnv>): Record<string, string> {
  const headers: Record<string, string> = {};
  if (env.gowaUsername && env.gowaPassword) {
    headers.Authorization =
      'Basic ' + Buffer.from(`${env.gowaUsername}:${env.gowaPassword}`).toString('base64');
  }
  if (env.gowaDeviceId) headers['X-Device-Id'] = env.gowaDeviceId;
  return headers;
}

export interface GowaQrResult {
  ok: boolean;
  configured: boolean;
  qrLink: string | null;
  qrDurationSec: number | null;
  device: string;
  message?: string;
}

/**
 * Ambil tautan/gambar QR login pairing dari server GoWA (/app/login).
 */
export async function fetchGowaLoginQr(): Promise<GowaQrResult> {
  const env = getEnv();
  const device = env.gowaDeviceId || env.adminWaNumber;
  if (!env.gowaBaseUrl || !env.gowaUsername || !env.gowaPassword) {
    return {
      ok: false,
      configured: false,
      qrLink: null,
      qrDurationSec: null,
      device,
      message: 'GOWA_BASE_URL, GOWA_USERNAME, dan GOWA_PASSWORD belum dikonfigurasi di environment server.',
    };
  }
  try {
    const devId = encodeURIComponent(device);
    const v10Qr = await fetch(`${env.gowaBaseUrl}/devices/${devId}/login`, {
      method: 'GET',
      headers: buildGowaHeaders(env),
      signal: AbortSignal.timeout(12_000),
    }).catch(() => null);
    if (v10Qr?.ok) {
      const data = (await v10Qr.json().catch(() => null)) as {
        message?: string;
        results?: { qr_link?: string; qr_duration?: number };
      } | null;
      const qrLink = data?.results?.qr_link ?? null;
      if (qrLink) {
        return {
          ok: true,
          configured: true,
          qrLink,
          qrDurationSec: typeof data?.results?.qr_duration === 'number' ? data.results.qr_duration : null,
          device,
          message: 'Scan QR ini dari WhatsApp Perangkat Tertaut.',
        };
      }
    }
    const response = await fetch(`${env.gowaBaseUrl}/app/login`, {
      method: 'GET',
      headers: buildGowaHeaders(env),
      signal: AbortSignal.timeout(12_000),
    });
    const data = (await response.json().catch(() => null)) as {
      code?: string;
      message?: string;
      results?: { qr_link?: string; qr_duration?: number };
    } | null;
    if (!response.ok) {
      return {
        ok: false,
        configured: true,
        qrLink: null,
        qrDurationSec: null,
        device,
        message: data?.message || `GoWA menolak permintaan QR (HTTP ${response.status}).`,
      };
    }
    const qrLink = data?.results?.qr_link ?? null;
    return {
      ok: Boolean(qrLink),
      configured: true,
      qrLink,
      qrDurationSec: typeof data?.results?.qr_duration === 'number' ? data.results.qr_duration : null,
      device,
      message: qrLink ? 'Scan QR ini dari WhatsApp Perangkat Tertaut.' : data?.message || 'Perangkat mungkin sudah terhubung.',
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      qrLink: null,
      qrDurationSec: null,
      device,
      message: err instanceof Error ? err.message : 'Gagal menghubungi server GoWA.',
    };
  }
}

export interface GowaChatSummary {
  jid: string;
  wa: string;
  name: string;
  lastMessageTime: string;
  archived: boolean;
  unreadCount?: number;
}

export interface GowaContactRecord {
  wa: string;
  jid: string;
  displayName: string;
  fullName: string;
  firstName: string;
  pushName: string;
  businessName: string;
}

export interface GowaChatMessageRecord {
  id: string;
  chatJid: string;
  senderJid: string;
  senderDisplayName: string;
  content: string;
  timestamp: string;
  isFromMe: boolean;
  mediaType: string | null;
  filename: string | null;
  fileLength: number | null;
  repliedToId: string | null;
  reactions: Array<{ emoji: string; senderJid: string }>;
  viewOnce?: boolean;
  forwarded?: boolean;
}

function isGowaConfigured(env: ReturnType<typeof getEnv>): boolean {
  return Boolean(
    env.waProvider === 'gowa' && env.gowaBaseUrl && env.gowaUsername && env.gowaPassword,
  );
}

function isGowaRecordViewOnce(item: {
  media_type?: unknown;
  view_once?: unknown;
  is_view_once?: unknown;
  viewOnce?: unknown;
  context_metadata?: string | null;
}): boolean {
  if (item.view_once || item.is_view_once || item.viewOnce) return true;
  const media = String(item.media_type ?? '').trim().toLowerCase();
  if (media.includes('view_once') || media.includes('viewonce')) return true;
  if (typeof item.context_metadata === 'string' && item.context_metadata.trim()) {
    try {
      const ctx = JSON.parse(item.context_metadata) as Record<string, unknown>;
      if (ctx.view_once || ctx.is_view_once || ctx.viewOnce) return true;
    } catch {
      /* abaikan context_metadata korup */
    }
  }
  return false;
}

export function extractGowaMessageText(item: {
  content?: unknown;
  caption?: unknown;
  media_type?: unknown;
  filename?: unknown;
  view_once?: unknown;
  is_view_once?: unknown;
  viewOnce?: unknown;
  context_metadata?: string | null;
}): string {
  const raw = String(item.content ?? item.caption ?? '').trim();
  const media = String(item.media_type ?? '').trim().toLowerCase();
  const isViewOnce = isGowaRecordViewOnce(item);
  if (isViewOnce) {
    const label = media.includes('video')
      ? '[Video sekali lihat]'
      : media.includes('audio') || media === 'ptt'
        ? '[Pesan suara sekali lihat]'
        : media.includes('image') || media.includes('photo')
          ? '[Foto sekali lihat]'
          : '[Media sekali lihat]';
    if (!raw) return label;
    return /^\[(foto|video|pesan suara|media) sekali lihat\]/i.test(raw) ? raw : `${label}\n${raw}`;
  }
  if (raw) return raw;
  const filename = String(item.filename ?? '').trim().slice(0, 80);
  if (!media) return '';
  if (media === 'image') return filename ? `[Gambar WhatsApp: ${filename}]` : '[Gambar WhatsApp]';
  if (media === 'video') return filename ? `[Video WhatsApp: ${filename}]` : '[Video WhatsApp]';
  if (media === 'audio' || media === 'ptt') return '[Pesan suara WhatsApp]';
  if (media === 'document') return filename ? `[Dokumen WhatsApp: ${filename}]` : '[Dokumen WhatsApp]';
  if (media === 'audio_sticker' || media === 'audiosticker') return '[Stiker suara WhatsApp]';
  if (media === 'sticker') return '[Stiker WhatsApp]';
  if (media === 'location') return '[Lokasi WhatsApp]';
  if (media === 'contact' || media === 'vcard') return '[Kontak WhatsApp]';
  if (media === 'call') return '[Panggilan WhatsApp]';
  return `[Media WhatsApp: ${media}]`;
}

export function parseGowaContactsResponse(payload: unknown): GowaContactRecord[] {
  const data = payload as {
    results?: {
      data?: Array<{
        jid?: string;
        lid?: string;
        name?: string;
        full_name?: string;
        first_name?: string;
        push_name?: string;
        business_name?: string;
      }>;
    };
  } | null;
  const rows = Array.isArray(data?.results?.data) ? data!.results!.data! : [];
  const byWa = new Map<string, GowaContactRecord>();
  for (const r of rows) {
    const jid = String(r.jid ?? '').trim();
    const wa = parseWaPeerNumber(jid);
    if (!wa) continue;
    const fullName = cleanWaDisplayName(r.full_name);
    const firstName = cleanWaDisplayName(r.first_name);
    const pushName = cleanWaDisplayName(r.push_name);
    const businessName = cleanWaDisplayName(r.business_name);
    const fallbackName = cleanWaDisplayName(r.name);
    const displayName = fullName || firstName || businessName || pushName || fallbackName || '';
    const existing = byWa.get(wa);
    if (!existing) {
      byWa.set(wa, { wa, jid, displayName, fullName, firstName, pushName, businessName });
    } else {
      byWa.set(wa, {
        wa,
        jid: existing.jid || jid,
        fullName: existing.fullName || fullName,
        firstName: existing.firstName || firstName,
        pushName: existing.pushName || pushName,
        businessName: existing.businessName || businessName,
        displayName: existing.displayName || displayName,
      });
    }
  }
  return [...byWa.values()];
}

export function parseGowaMessagesResponse(payload: unknown): {
  messages: GowaChatMessageRecord[];
  total: number;
} {
  const data = payload as {
    results?: {
      data?: Array<{
        id?: string;
        chat_jid?: string;
        sender_jid?: string;
        sender_display_name?: string;
        content?: string;
        caption?: string | null;
        timestamp?: string;
        is_from_me?: boolean;
        media_type?: string | null;
        filename?: string | null;
        file_length?: number | null;
        view_once?: boolean | null;
        is_view_once?: boolean | null;
        viewOnce?: boolean | null;
        is_forwarded?: boolean | null;
        forwarded?: boolean | null;
        isForwarded?: boolean | null;
        context_metadata?: string | null;
        reactions?: Array<{ emoji?: string; sender_jid?: string; sender?: string }>;
      }>;
      pagination?: { total?: number };
    };
  } | null;
  const rows = Array.isArray(data?.results?.data) ? data!.results!.data! : [];
  const messages: GowaChatMessageRecord[] = [];
  for (const r of rows) {
    const id = String(r.id ?? '').trim();
    if (!id) continue;
    const content = extractGowaMessageText(r);
    if (!content) continue;
    let repliedToId: string | null = null;
    let ctxForwarded = false;
    if (typeof r.context_metadata === 'string' && r.context_metadata.trim()) {
      try {
        const ctx = JSON.parse(r.context_metadata) as {
          replied_to_id?: unknown;
          is_forwarded?: unknown;
          forwarded?: unknown;
          isForwarded?: unknown;
        };
        if (typeof ctx.replied_to_id === 'string' && ctx.replied_to_id.trim()) {
          repliedToId = ctx.replied_to_id.trim();
        }
        ctxForwarded = Boolean(ctx.is_forwarded || ctx.forwarded || ctx.isForwarded);
      } catch {
        /* abaikan context_metadata korup */
      }
    }
    const reactions = Array.isArray(r.reactions)
      ? r.reactions
          .map((item) => ({
            emoji: String(item.emoji ?? '').trim(),
            senderJid: String(item.sender_jid ?? item.sender ?? '').trim(),
          }))
          .filter((item) => Boolean(item.emoji))
      : [];
    const viewOnce = isGowaRecordViewOnce(r);
    const forwarded = Boolean(r.is_forwarded || r.forwarded || r.isForwarded || ctxForwarded);
    messages.push({
      id,
      chatJid: String(r.chat_jid ?? '').trim(),
      senderJid: String(r.sender_jid ?? '').trim(),
      senderDisplayName: cleanWaDisplayName(r.sender_display_name),
      content,
      timestamp: String(r.timestamp ?? '').trim(),
      isFromMe: Boolean(r.is_from_me),
      mediaType: r.media_type ? String(r.media_type) : null,
      filename: r.filename ? String(r.filename) : null,
      fileLength: typeof r.file_length === 'number' ? r.file_length : null,
      repliedToId,
      reactions,
      ...(viewOnce ? { viewOnce: true } : {}),
      ...(forwarded ? { forwarded: true } : {}),
    });
  }
  const total =
    typeof data?.results?.pagination?.total === 'number'
      ? data.results.pagination.total
      : messages.length;
  return { messages, total };
}

/**
 * Ambil daftar percakapan terbaru dari GoWA v10 (/chats?limit=...).
 */
export async function fetchGowaChats(limit = 50): Promise<{
  ok: boolean;
  chats: GowaChatSummary[];
  total: number;
  error?: string;
}> {
  const env = getEnv();
  if (!isGowaConfigured(env)) {
    return { ok: false, chats: [], total: 0, error: 'GoWA belum dikonfigurasi.' };
  }
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit || 50)));
  try {
    const response = await fetch(`${env.gowaBaseUrl}/chats?limit=${safeLimit}`, {
      method: 'GET',
      headers: buildGowaHeaders(env),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return { ok: false, chats: [], total: 0, error: `GoWA HTTP ${response.status}` };
    }
    const data = (await response.json().catch(() => null)) as {
      results?: {
        data?: Array<{
          jid?: string;
          name?: string;
          last_message_time?: string;
          archived?: boolean;
          unread_count?: number;
        }>;
        pagination?: { total?: number };
      };
    } | null;
    const rows = Array.isArray(data?.results?.data) ? data!.results!.data! : [];
    const chats: GowaChatSummary[] = [];
    for (const r of rows) {
      const jid = String(r.jid ?? '').trim();
      const wa = parseWaPeerNumber(jid);
      if (!wa) continue;
      chats.push({
        jid,
        wa,
        name: cleanWaDisplayName(r.name),
        lastMessageTime: String(r.last_message_time ?? ''),
        archived: Boolean(r.archived),
        unreadCount: typeof r.unread_count === 'number' ? r.unread_count : undefined,
      });
    }
    return {
      ok: true,
      chats,
      total:
        typeof data?.results?.pagination?.total === 'number'
          ? data.results.pagination.total
          : chats.length,
    };
  } catch (err) {
    return {
      ok: false,
      chats: [],
      total: 0,
      error: err instanceof Error ? err.message : 'Gagal mengambil daftar chat GoWA.',
    };
  }
}

/**
 * Ambil seluruh kontak WhatsApp tersinkron dari GoWA v10
 * (/user/my/contacts/detailed, fallback ke /user/my/contacts).
 */
export async function fetchGowaContactsDetailed(limit = 500): Promise<{
  ok: boolean;
  contacts: GowaContactRecord[];
  error?: string;
}> {
  const env = getEnv();
  if (!isGowaConfigured(env)) {
    return { ok: false, contacts: [], error: 'GoWA belum dikonfigurasi.' };
  }
  const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit || 500)));
  const headers = buildGowaHeaders(env);
  try {
    let response = await fetch(
      `${env.gowaBaseUrl}/user/my/contacts/detailed?limit=${safeLimit}&offset=0`,
      { method: 'GET', headers, signal: AbortSignal.timeout(12_000) },
    );
    if (response.status === 404) {
      response = await fetch(`${env.gowaBaseUrl}/user/my/contacts?limit=${safeLimit}&offset=0`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(12_000),
      });
    }
    if (!response.ok) {
      return { ok: false, contacts: [], error: `GoWA HTTP ${response.status}` };
    }
    const payload = await response.json().catch(() => null);
    return { ok: true, contacts: parseGowaContactsResponse(payload) };
  } catch (err) {
    return {
      ok: false,
      contacts: [],
      error: err instanceof Error ? err.message : 'Gagal mengambil kontak GoWA.',
    };
  }
}

/**
 * Ambil nama & status pengguna dari GoWA (/user/info?phone=...).
 */
export async function fetchGowaUserInfo(phone: string): Promise<{
  ok: boolean;
  name: string;
  verifiedName: string;
  status: string;
  error?: string;
}> {
  const env = getEnv();
  const jid = toWaJid(phone);
  if (!isGowaConfigured(env) || !jid) {
    return { ok: false, name: '', verifiedName: '', status: '' };
  }
  try {
    const response = await fetch(
      `${env.gowaBaseUrl}/user/info?phone=${encodeURIComponent(jid)}`,
      {
        method: 'GET',
        headers: buildGowaHeaders(env),
        signal: AbortSignal.timeout(6_000),
      },
    );
    if (!response.ok) {
      return { ok: false, name: '', verifiedName: '', status: '', error: `HTTP ${response.status}` };
    }
    const payload = (await response.json().catch(() => null)) as {
      results?: {
        data?: Array<{ name?: string; verified_name?: string; status?: string }>;
      };
    } | null;
    const item = payload?.results?.data?.[0];
    const verifiedName = cleanWaDisplayName(item?.verified_name);
    const savedName = cleanWaDisplayName(item?.name);
    return {
      ok: true,
      name: savedName || verifiedName,
      verifiedName,
      status: String(item?.status ?? '').trim().slice(0, 200),
    };
  } catch (err) {
    return {
      ok: false,
      name: '',
      verifiedName: '',
      status: '',
      error: err instanceof Error ? err.message : 'Gagal mengambil info pengguna WA.',
    };
  }
}

/**
 * Ambil riwayat pesan untuk satu chat dari GoWA (/chat/{jid}/messages).
 */
export async function fetchGowaChatMessages(
  phoneOrJid: string,
  limit = 50,
  offset = 0,
): Promise<{
  ok: boolean;
  chatName: string;
  messages: GowaChatMessageRecord[];
  total: number;
  error?: string;
}> {
  const env = getEnv();
  const jid = toWaJid(phoneOrJid);
  if (!isGowaConfigured(env) || !jid) {
    return { ok: false, chatName: '', messages: [], total: 0, error: 'GoWA belum siap.' };
  }
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit || 50)));
  const safeOffset = Math.max(0, Math.floor(offset || 0));
  try {
    const response = await fetch(
      `${env.gowaBaseUrl}/chat/${encodeURIComponent(jid)}/messages?limit=${safeLimit}&offset=${safeOffset}`,
      {
        method: 'GET',
        headers: buildGowaHeaders(env),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) {
      return {
        ok: false,
        chatName: '',
        messages: [],
        total: 0,
        error: `GoWA HTTP ${response.status}`,
      };
    }
    const payload = (await response.json().catch(() => null)) as {
      results?: { chat_info?: { name?: string } };
    } | null;
    const parsed = parseGowaMessagesResponse(payload);
    return {
      ok: true,
      chatName: cleanWaDisplayName(payload?.results?.chat_info?.name),
      messages: parsed.messages,
      total: parsed.total,
    };
  } catch (err) {
    return {
      ok: false,
      chatName: '',
      messages: [],
      total: 0,
      error: err instanceof Error ? err.message : 'Gagal mengambil pesan GoWA.',
    };
  }
}

/**
 * Ambil byte foto profil WA lewat server agar CSP `img-src 'self'` tetap ketat
 * dan kredensial GoWA tidak pernah bocor ke browser.
 */
export async function fetchGowaAvatarImage(phone: string, full = false): Promise<{
  ok: boolean;
  contentType?: string;
  body?: Buffer;
  status: number;
}> {
  const env = getEnv();
  const jid = toWaJid(phone);
  if (!isGowaConfigured(env) || !jid) return { ok: false, status: 404 };
  const tryPreviewValues = full ? [false, true] : [true];
  try {
    let avatarUrl = '';
    let lastStatus = 404;
    for (const isPreview of tryPreviewValues) {
      const metaRes = await fetch(
        `${env.gowaBaseUrl}/user/avatar?phone=${encodeURIComponent(jid)}&is_preview=${isPreview ? 'true' : 'false'}`,
        {
          method: 'GET',
          headers: buildGowaHeaders(env),
          signal: AbortSignal.timeout(full ? 8_000 : 6_000),
        },
      );
      lastStatus = metaRes.status;
      if (!metaRes.ok) continue;
      const meta = (await metaRes.json().catch(() => null)) as {
        results?: { url?: string };
      } | null;
      const url = String(meta?.results?.url ?? '').trim();
      if (url && /^https:\/\/[a-z0-9.-]*whatsapp\.net\//i.test(url)) {
        avatarUrl = url;
        break;
      }
    }
    if (!avatarUrl) {
      return { ok: false, status: lastStatus === 403 ? 403 : 404 };
    }
    const imgRes = await fetch(avatarUrl, { signal: AbortSignal.timeout(full ? 8_000 : 6_000) });
    if (!imgRes.ok) return { ok: false, status: imgRes.status };
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return { ok: false, status: 415 };
    const body = Buffer.from(await imgRes.arrayBuffer());
    const maxBytes = full ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
    if (body.length === 0 || body.length > maxBytes) return { ok: false, status: 413 };
    return { ok: true, contentType, body, status: 200 };
  } catch {
    return { ok: false, status: 502 };
  }
}

export async function markGowaChatRead(phoneOrJid: string, read = true): Promise<boolean> {
  const env = getEnv();
  const jid = toWaJid(phoneOrJid);
  if (!isGowaConfigured(env) || !jid) return false;
  try {
    const res = await fetch(`${env.gowaBaseUrl}/chat/${encodeURIComponent(jid)}/read`, {
      method: 'POST',
      headers: { ...buildGowaHeaders(env), 'content-type': 'application/json' },
      body: JSON.stringify({ read }),
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function archiveGowaChat(phoneOrJid: string, archived: boolean): Promise<boolean> {
  const jid = toWaJid(phoneOrJid);
  if (!jid) return false;
  const r = await gowaPostJson(`/chat/${encodeURIComponent(jid)}/archive`, { archived }, 6_000);
  return r.ok;
}

export async function muteGowaChat(phoneOrJid: string, muted: boolean): Promise<boolean> {
  const jid = toWaJid(phoneOrJid);
  if (!jid) return false;
  const r = await gowaPostJson(`/chat/${encodeURIComponent(jid)}/mute`, { muted }, 6_000);
  return r.ok;
}

export async function pinGowaChat(phoneOrJid: string, pinned: boolean): Promise<boolean> {
  const jid = toWaJid(phoneOrJid);
  if (!jid) return false;
  const r = await gowaPostJson(`/chat/${encodeURIComponent(jid)}/pin`, { pinned }, 6_000);
  return r.ok;
}

export async function reactGowaMessage(
  messageId: string,
  phoneOrJid: string,
  emoji: string,
): Promise<{ ok: boolean; error?: string }> {
  const env = getEnv();
  const jid = toWaJid(phoneOrJid);
  const cleanId = String(messageId ?? '').trim();
  if (!isGowaConfigured(env) || !jid || !cleanId) {
    return { ok: false, error: 'GoWA belum siap atau ID pesan tidak valid.' };
  }
  try {
    const res = await fetch(
      `${env.gowaBaseUrl}/message/${encodeURIComponent(cleanId)}/reaction`,
      {
        method: 'POST',
        headers: { ...buildGowaHeaders(env), 'content-type': 'application/json' },
        body: JSON.stringify({ phone: jid, emoji: String(emoji ?? '').slice(0, 8) }),
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!res.ok) return { ok: false, error: `GoWA HTTP ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal mengirim reaksi WA.' };
  }
}

export function normalizeWaReceiptType(raw: unknown): '' | 'sent' | 'delivered' | 'read' {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'read' || val === 'read-self' || val === 'played' || val === 'played-self') {
    return 'read';
  }
  if (val === 'delivered' || val === 'delivery') return 'delivered';
  if (val === 'server' || val === 'sent' || val === 'sender') return 'sent';
  return '';
}

async function gowaPostJson(
  pathSuffix: string,
  payload: Record<string, unknown>,
  timeoutMs = 8_000,
): Promise<{ ok: boolean; error?: string }> {
  const env = getEnv();
  if (!isGowaConfigured(env)) return { ok: false, error: 'GoWA belum aktif.' };
  try {
    const res = await fetch(`${env.gowaBaseUrl}${pathSuffix}`, {
      method: 'POST',
      headers: { ...buildGowaHeaders(env), 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { ok: false, error: `GoWA HTTP ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal menghubungi GoWA.' };
  }
}

export async function editGowaMessage(
  messageId: string,
  phoneOrJid: string,
  message: string,
): Promise<{ ok: boolean; error?: string }> {
  const jid = toWaJid(phoneOrJid);
  const id = String(messageId ?? '').trim();
  if (!jid || !id) return { ok: false, error: 'ID pesan atau nomor tidak valid.' };
  return gowaPostJson(`/message/${encodeURIComponent(id)}/update`, {
    phone: jid,
    message: message.slice(0, MAX_LENGTH),
  });
}

export async function revokeGowaMessage(
  messageId: string,
  phoneOrJid: string,
): Promise<{ ok: boolean; error?: string }> {
  const jid = toWaJid(phoneOrJid);
  const id = String(messageId ?? '').trim();
  if (!jid || !id) return { ok: false, error: 'ID pesan atau nomor tidak valid.' };
  return gowaPostJson(`/message/${encodeURIComponent(id)}/revoke`, { phone: jid });
}

export async function deleteGowaMessageForMe(
  messageId: string,
  phoneOrJid: string,
): Promise<{ ok: boolean; error?: string }> {
  const jid = toWaJid(phoneOrJid);
  const id = String(messageId ?? '').trim();
  if (!jid || !id) return { ok: false, error: 'ID pesan atau nomor tidak valid.' };
  return gowaPostJson(`/message/${encodeURIComponent(id)}/delete`, { phone: jid });
}

export async function starGowaMessage(
  messageId: string,
  phoneOrJid: string,
  starred: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const jid = toWaJid(phoneOrJid);
  const id = String(messageId ?? '').trim();
  if (!jid || !id) return { ok: false, error: 'ID pesan atau nomor tidak valid.' };
  return gowaPostJson(`/message/${encodeURIComponent(id)}/${starred ? 'star' : 'unstar'}`, {
    phone: jid,
  });
}

export async function pinGowaMessage(
  messageId: string,
  phoneOrJid: string,
  pinned: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const jid = toWaJid(phoneOrJid);
  const id = String(messageId ?? '').trim();
  if (!jid || !id) return { ok: false, error: 'ID pesan atau nomor tidak valid.' };
  return gowaPostJson(
    `/message/${encodeURIComponent(id)}/${pinned ? 'pin' : 'unpin'}`,
    pinned ? { phone: jid, duration: 604800 } : { phone: jid },
  );
}

export async function forwardGowaMessage(
  messageId: string,
  targetPhoneOrJid: string,
): Promise<{ ok: boolean; error?: string }> {
  const jid = toWaJid(targetPhoneOrJid);
  const id = String(messageId ?? '').trim();
  if (!jid || !id) return { ok: false, error: 'ID pesan atau tujuan tidak valid.' };
  return gowaPostJson(`/message/${encodeURIComponent(id)}/forward`, { phone: jid });
}

export async function subscribeGowaPresence(phoneOrJid: string): Promise<boolean> {
  const jid = toWaJid(phoneOrJid);
  if (!jid) return false;
  const r = await gowaPostJson('/user/presence/subscribe', { phone: jid }, 4_000);
  return r.ok;
}

export async function sendGowaChatPresence(
  phoneOrJid: string,
  action: 'start' | 'recording' | 'stop',
): Promise<boolean> {
  const jid = toWaJid(phoneOrJid);
  if (!jid) return false;
  const r = await gowaPostJson('/send/chat-presence', { phone: jid, action }, 4_000);
  return r.ok;
}

/**
 * Unduh & dekripsi media pesan WhatsApp dari GoWA v10 (`GET /message/:id/download?phone=...`).
 * Mendukung respons JSON `{ results: { file_url, file_path, media_type, filename } }`
 * maupun stream biner langsung. Hanya mengambil URL dari origin `GOWA_BASE_URL` (anti-SSRF).
 */
export async function fetchGowaMessageMedia(
  phoneOrJid: string,
  waMessageId: string,
  part: 'media' | 'audio' = 'media',
): Promise<{
  ok: boolean;
  contentType?: string;
  filename?: string;
  body?: Buffer;
  status: number;
  hasAudioMeta?: boolean;
  isAnimated?: boolean;
}> {
  const env = getEnv();
  const jid =
    phoneOrJid.trim().toLowerCase() === 'status@broadcast'
      ? 'status@broadcast'
      : toWaJid(phoneOrJid);
  const cleanId = String(waMessageId ?? '').trim();
  if (!isGowaConfigured(env) || !jid || !cleanId) return { ok: false, status: 404 };
  try {
    const queryPart = part === 'audio' ? '&part=audio' : '';
    const res = await fetch(
      `${env.gowaBaseUrl}/message/${encodeURIComponent(cleanId)}/download?phone=${encodeURIComponent(jid)}${queryPart}`,
      {
        method: 'GET',
        headers: buildGowaHeaders(env),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) return { ok: false, status: res.status };
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0 || buf.length > 20 * 1024 * 1024) return { ok: false, status: 413 };
      if (part === 'audio' && !ct.toLowerCase().startsWith('audio/')) {
        const meta = inspectWebpStickerBuffer(buf);
        return {
          ok: false,
          status: 404,
          hasAudioMeta: meta.hasAudioMeta,
          isAnimated: meta.isAnimated,
        };
      }
      return { ok: true, contentType: ct || 'application/octet-stream', body: buf, status: 200 };
    }
    const json = (await res.json().catch(() => null)) as {
      results?: {
        media_type?: string;
        filename?: string;
        file_path?: string;
        file_url?: string;
        audio_url?: string;
        audio_file_url?: string;
        audio_file_path?: string;
        audio_mime_type?: string;
      };
    } | null;
    const r = json?.results;
    if (!r) return { ok: false, status: 404 };
    const gowaOrigin = new URL(env.gowaBaseUrl).origin;
    const safeGowaUrl = (rawUrl?: string, rawPath?: string): string => {
      if (rawUrl) {
        try {
          const parsed = new URL(rawUrl);
          if (parsed.origin === gowaOrigin) return parsed.toString();
        } catch {
          /* lanjut ke path */
        }
      }
      if (rawPath) {
        const rel = String(rawPath).replace(/^\/+/, '');
        if (rel && !rel.includes('..')) return `${env.gowaBaseUrl}/${rel}`;
      }
      return '';
    };
    if (part === 'audio') {
      const explicitAudioUrl = safeGowaUrl(r.audio_file_url || r.audio_url, r.audio_file_path);
      const isDirectAudio =
        String(r.media_type ?? '').toLowerCase() === 'audio' ||
        String(r.media_type ?? '').toLowerCase() === 'ptt';
      const candidateUrl = explicitAudioUrl || (isDirectAudio ? safeGowaUrl(r.file_url, r.file_path) : '');
      if (!candidateUrl) {
        const visualUrl = safeGowaUrl(r.file_url, r.file_path);
        if (visualUrl) {
          const vRes = await fetch(visualUrl, {
            method: 'GET',
            headers: buildGowaHeaders(env),
            signal: AbortSignal.timeout(10_000),
          }).catch(() => null);
          if (vRes?.ok) {
            const vBuf = Buffer.from(await vRes.arrayBuffer());
            const meta = inspectWebpStickerBuffer(vBuf);
            return {
              ok: false,
              status: 404,
              hasAudioMeta: meta.hasAudioMeta,
              isAnimated: meta.isAnimated,
            };
          }
        }
        return { ok: false, status: 404 };
      }
      const audioRes = await fetch(candidateUrl, {
        method: 'GET',
        headers: buildGowaHeaders(env),
        signal: AbortSignal.timeout(20_000),
      });
      if (!audioRes.ok) return { ok: false, status: audioRes.status };
      const audioBuf = Buffer.from(await audioRes.arrayBuffer());
      if (audioBuf.length === 0 || audioBuf.length > 10 * 1024 * 1024) return { ok: false, status: 413 };
      const rawAudioCt = audioRes.headers.get('content-type') || '';
      const resolvedAudioCt =
        rawAudioCt.toLowerCase().startsWith('audio/')
          ? rawAudioCt
          : r.audio_mime_type && r.audio_mime_type.toLowerCase().startsWith('audio/')
            ? r.audio_mime_type
            : 'audio/ogg';
      return {
        ok: true,
        contentType: resolvedAudioCt,
        filename: 'suara-stiker.ogg',
        body: audioBuf,
        status: 200,
      };
    }
    const targetUrl = safeGowaUrl(r.file_url, r.file_path);
    if (!targetUrl) return { ok: false, status: 404 };
    const fileRes = await fetch(targetUrl, {
      method: 'GET',
      headers: buildGowaHeaders(env),
      signal: AbortSignal.timeout(20_000),
    });
    if (!fileRes.ok) return { ok: false, status: fileRes.status };
    const buf = Buffer.from(await fileRes.arrayBuffer());
    if (buf.length === 0 || buf.length > 20 * 1024 * 1024) return { ok: false, status: 413 };
    const rawFileCt = fileRes.headers.get('content-type') || '';
    const resolvedCt =
      rawFileCt && !rawFileCt.includes('octet-stream')
        ? rawFileCt
        : mimeFromWaMediaType(r.media_type, r.filename);
    return {
      ok: true,
      contentType: resolvedCt,
      filename: defaultFilenameForWaMedia(r.media_type, r.filename),
      body: buf,
      status: 200,
    };
  } catch {
    return { ok: false, status: 502 };
  }
}

export async function sendGowaMediaBuffer(input: {
  to: string;
  kind: 'image' | 'video' | 'audio' | 'document' | 'sticker';
  buffer: Buffer;
  filename: string;
  mime: string;
  caption?: string;
  replyMessageId?: string;
  ptt?: boolean;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const env = getEnv();
  const jid =
    input.to.trim().toLowerCase() === 'status@broadcast' ? 'status@broadcast' : toWaJid(input.to);
  if (!isGowaConfigured(env) || !jid) {
    return { ok: false, error: 'GoWA belum aktif atau nomor tidak valid.' };
  }
  const endpoint =
    input.kind === 'image'
      ? '/send/image'
      : input.kind === 'video'
        ? '/send/video'
        : input.kind === 'audio'
          ? '/send/audio'
          : input.kind === 'sticker'
            ? '/send/sticker'
            : '/send/file';
  const fieldName =
    input.kind === 'image'
      ? 'image'
      : input.kind === 'video'
        ? 'video'
        : input.kind === 'audio'
          ? 'audio'
          : input.kind === 'sticker'
            ? 'sticker'
            : 'file';
  const form = new FormData();
  form.append('phone', jid);
  if (input.caption && input.kind !== 'audio' && input.kind !== 'sticker') {
    form.append('caption', input.caption.slice(0, 1000));
  }
  if (input.kind === 'audio' && input.ptt) {
    form.append('ptt', 'true');
  }
  if (input.replyMessageId) {
    form.append('reply_message_id', input.replyMessageId);
  }
  const blob = new Blob([new Uint8Array(input.buffer)], {
    type: input.mime || 'application/octet-stream',
  });
  form.append(fieldName, blob, input.filename || 'media');
  try {
    const res = await fetch(`${env.gowaBaseUrl}${endpoint}`, {
      method: 'POST',
      headers: buildGowaHeaders(env),
      body: form,
      signal: AbortSignal.timeout(25_000),
    });
    const data = (await res.json().catch(() => null)) as {
      code?: string;
      message?: string;
      results?: { message_id?: string };
    } | null;
    const ok = res.ok && (!data?.code || data.code.toUpperCase() === 'SUCCESS');
    return {
      ok,
      messageId:
        typeof data?.results?.message_id === 'string' ? data.results.message_id.trim() : undefined,
      error: ok ? undefined : data?.message || `GoWA HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengirim media ke GoWA.',
    };
  }
}

async function gowaPostSendJson(
  pathSuffix: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const env = getEnv();
  if (!isGowaConfigured(env)) return { ok: false, error: 'GoWA belum aktif.' };
  try {
    const res = await fetch(`${env.gowaBaseUrl}${pathSuffix}`, {
      method: 'POST',
      headers: { ...buildGowaHeaders(env), 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });
    const data = (await res.json().catch(() => null)) as {
      code?: string;
      message?: string;
      results?: { message_id?: string };
    } | null;
    const ok = res.ok && (!data?.code || data.code.toUpperCase() === 'SUCCESS');
    return {
      ok,
      messageId:
        typeof data?.results?.message_id === 'string' ? data.results.message_id.trim() : undefined,
      error: ok ? undefined : data?.message || `GoWA HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi GoWA.',
    };
  }
}

export async function sendGowaContact(
  to: string,
  contactName: string,
  contactPhone: string,
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const jid = toWaJid(to);
  const cleanPhone = normalizeWA(contactPhone);
  if (!jid || !cleanPhone || !contactName.trim()) {
    return { ok: false, error: 'Data kontak tidak lengkap.' };
  }
  return gowaPostSendJson('/send/contact', {
    phone: jid,
    contact_name: contactName.trim().slice(0, 80),
    contact_phone: cleanPhone,
  });
}

export async function sendGowaPoll(
  to: string,
  question: string,
  options: string[],
  maxAnswer = 1,
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const jid = toWaJid(to);
  const cleanOptions = options.map((o) => o.trim().slice(0, 100)).filter(Boolean).slice(0, 12);
  if (!jid || !question.trim() || cleanOptions.length < 2) {
    return { ok: false, error: 'Pertanyaan & minimal 2 opsi wajib diisi.' };
  }
  return gowaPostSendJson('/send/poll', {
    phone: jid,
    question: question.trim().slice(0, 255),
    options: cleanOptions,
    max_answer: Math.max(1, Math.min(cleanOptions.length, Math.floor(maxAnswer || 1))),
  });
}

export async function sendGowaLocation(
  to: string,
  latitude: string,
  longitude: string,
  name = '',
  address = '',
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const jid = toWaJid(to);
  if (!jid || !latitude.trim() || !longitude.trim()) {
    return { ok: false, error: 'Koordinat lokasi tidak valid.' };
  }
  return gowaPostSendJson('/send/location', {
    phone: jid,
    latitude: latitude.trim(),
    longitude: longitude.trim(),
    name: name.trim().slice(0, 120),
    address: address.trim().slice(0, 240),
  });
}

/** Kirim Snap / Status teks WhatsApp ke `status@broadcast` via GoWA. */
export async function sendGowaTextStatus(input: {
  text: string;
  backgroundColor?: string;
  textColor?: string;
  font?: number;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const message = input.text.trim().slice(0, 700);
  if (!message) return { ok: false, error: 'Isi status tidak boleh kosong.' };
  const bg = /^#[0-9a-fA-F]{6}$/.test(input.backgroundColor ?? '')
    ? input.backgroundColor
    : '#111b21';
  const fg = /^#[0-9a-fA-F]{6}$/.test(input.textColor ?? '')
    ? input.textColor
    : '#ffffff';
  return gowaPostSendJson('/send/message', {
    phone: 'status@broadcast',
    message,
    background_color: bg,
    text_color: fg,
    font: typeof input.font === 'number' ? input.font : 1,
  });
}

/** Hapus / tarik kembali Snap / Status WhatsApp milik sendiri via GoWA. */
export async function revokeGowaStatus(
  messageId: string,
): Promise<{ ok: boolean; error?: string }> {
  const cleanId = String(messageId ?? '').trim();
  if (!cleanId) return { ok: false, error: 'ID status kosong.' };
  const env = getEnv();
  if (!isGowaConfigured(env)) return { ok: false, error: 'GoWA belum aktif.' };
  try {
    const res = await fetch(
      `${env.gowaBaseUrl}/message/${encodeURIComponent(cleanId)}/revoke`,
      {
        method: 'POST',
        headers: { ...buildGowaHeaders(env), 'content-type': 'application/json' },
        body: JSON.stringify({ phone: 'status@broadcast' }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    const data = (await res.json().catch(() => null)) as {
      code?: string;
      message?: string;
    } | null;
    const ok = res.ok && (!data?.code || data.code.toUpperCase() === 'SUCCESS');
    return { ok, error: ok ? undefined : data?.message || `GoWA HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghapus status di GoWA.',
    };
  }
}

/**
 * Verifikasi HMAC-SHA256 webhook GoWA (X-Hub-Signature-256).
 */
export function verifyGowaWebhookSignature(rawBody: string, signatureHeader: string): boolean {
  const env = getEnv();
  if (!env.waWebhookSecret || !signatureHeader) return false;
  const clean = signatureHeader.trim();
  const expectedHex = crypto.createHmac('sha256', env.waWebhookSecret).update(rawBody).digest('hex');
  const expectedWithPrefix = `sha256=${expectedHex}`;
  const candidate = clean.startsWith('sha256=') ? expectedWithPrefix : expectedHex;
  const a = Buffer.from(clean);
  const b = Buffer.from(candidate);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
