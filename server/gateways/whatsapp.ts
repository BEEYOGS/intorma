import crypto from 'node:crypto';
import { getEnv } from '../env';
import { normalizeWA } from '../../src/lib/format';

export interface WaSendResult {
  ok: boolean;
  provider: 'fonnte' | 'cloud' | 'openwa' | 'gowa';
  configured: boolean;
  status: number;
  error?: string;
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
      const data = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
      const ok = response.ok && (data?.code === 'SUCCESS' || data?.code === 'success' || response.status === 200);
      return {
        ok,
        provider: 'gowa',
        configured: true,
        status: response.status,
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
  name: string;
  lastMessageTime: string;
  archived: boolean;
}

/**
 * Ambil daftar percakapan terbaru dari GoWA v10 (/chats?limit=...).
 */
export async function fetchGowaChats(limit = 20): Promise<{
  ok: boolean;
  chats: GowaChatSummary[];
  total: number;
  error?: string;
}> {
  const env = getEnv();
  if (!env.gowaBaseUrl || !env.gowaUsername || !env.gowaPassword) {
    return { ok: false, chats: [], total: 0, error: 'GoWA belum dikonfigurasi.' };
  }
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit || 20)));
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
        data?: Array<{ jid?: string; name?: string; last_message_time?: string; archived?: boolean }>;
        pagination?: { total?: number };
      };
    } | null;
    const rows = Array.isArray(data?.results?.data) ? data!.results!.data! : [];
    return {
      ok: true,
      chats: rows.map((r) => ({
        jid: String(r.jid ?? ''),
        name: String(r.name || r.jid || 'Tanpa nama'),
        lastMessageTime: String(r.last_message_time ?? ''),
        archived: Boolean(r.archived),
      })),
      total: typeof data?.results?.pagination?.total === 'number' ? data.results.pagination.total : rows.length,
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
