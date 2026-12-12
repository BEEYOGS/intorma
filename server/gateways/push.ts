/**
 * Web Push (VAPID) — notifikasi yang tetap masuk saat tab/aplikasi ditutup.
 * Kunci privat hanya hidup di server; browser hanya menerima kunci publik.
 */
import * as webpush from 'web-push';
import { logger } from '../logger';
import { resolveVapidKeys, type VapidKeys } from '../lib/vapid';
import type { PushSubscriptionRecord } from '../store';

export interface PushNotificationPayload {
  title: string;
  body: string;
  /** Path internal aplikasi, mis. /lacak/INT-... */
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  requireInteraction?: boolean;
  data?: Record<string, unknown>;
}

export interface PushDeliveryResult {
  configured: boolean;
  sent: number;
  removed: number;
  failed: number;
  deadEndpoints?: string[];
  error?: string;
}

interface ConfigurationState {
  ok: boolean;
  keys?: VapidKeys;
  error?: string;
}

let configuration: ConfigurationState | null = null;

async function ensureConfiguration(): Promise<ConfigurationState> {
  if (configuration) return configuration;
  const keys = await resolveVapidKeys();
  if (!keys) {
    configuration = { ok: false, error: 'Kunci VAPID belum bisa disiapkan di server.' };
    return configuration;
  }
  try {
    webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
    configuration = { ok: true, keys };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Konfigurasi VAPID tidak valid.';
    logger.warn('push', { msg: 'vapid configuration failed', fields: { error: message.slice(0, 200) } });
    configuration = { ok: false, error: message };
  }
  return configuration;
}

export async function isPushConfigured(): Promise<boolean> {
  return (await ensureConfiguration()).ok;
}

export async function pushConfigurationError(): Promise<string> {
  return (await ensureConfiguration()).error ?? '';
}

export async function getPushPublicKey(): Promise<string> {
  const config = await ensureConfiguration();
  return config.ok ? (config.keys?.publicKey ?? '') : '';
}

/** Kunci publik + status, dipakai endpoint status agar tidak memanggil dua kali. */
export async function getPushConfigState(): Promise<{
  configured: boolean;
  publicKey: string;
  error?: string;
}> {
  const config = await ensureConfiguration();
  return {
    configured: config.ok,
    publicKey: config.ok ? (config.keys?.publicKey ?? '') : '',
    error: config.error,
  };
}

function subscriptionFor(record: PushSubscriptionRecord): webpush.PushSubscription {
  return {
    endpoint: record.endpoint,
    keys: { p256dh: record.p256dh, auth: record.auth },
  };
}

function payloadFor(payload: PushNotificationPayload): string {
  const url = payload.url?.startsWith('/') ? payload.url : '/';
  return JSON.stringify({
    title: payload.title.slice(0, 120),
    body: payload.body.slice(0, 500),
    url,
    tag: payload.tag?.slice(0, 80) || 'in-torma',
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    requireInteraction: Boolean(payload.requireInteraction),
    timestamp: Date.now(),
    data: { ...payload.data, url },
  });
}

/** Kirim ke banyak langganan; endpoint yang mati (404/410) otomatis dibuang oleh pemanggil. */
export async function deliverPush(
  records: readonly PushSubscriptionRecord[],
  payload: PushNotificationPayload,
): Promise<PushDeliveryResult> {
  const config = await ensureConfiguration();
  if (!config.ok) {
    return { configured: false, sent: 0, removed: 0, failed: 0, error: config.error };
  }
  if (records.length === 0) return { configured: true, sent: 0, removed: 0, failed: 0 };

  const body = payloadFor(payload);
  const dead: string[] = [];
  let sent = 0;
  let failed = 0;
  let lastError = '';

  await Promise.all(
    records.map(async (record) => {
      try {
        await webpush.sendNotification(subscriptionFor(record), body, {
          TTL: 60 * 60 * 12,
          urgency: 'high',
        });
        sent += 1;
      } catch (err) {
        const statusCode = Number((err as { statusCode?: number }).statusCode ?? 0);
        if (statusCode === 404 || statusCode === 410) {
          dead.push(record.endpoint);
          return;
        }
        failed += 1;
        lastError = err instanceof Error ? err.message : 'Gagal mengirim notifikasi.';
        logger.warn('push', {
          msg: 'push delivery failed',
          fields: { statusCode, error: lastError.slice(0, 200) },
        });
      }
    }),
  );

  return {
    configured: true,
    sent,
    removed: dead.length,
    failed,
    deadEndpoints: dead,
    error: failed > 0 ? lastError.slice(0, 300) : undefined,
  };
}
