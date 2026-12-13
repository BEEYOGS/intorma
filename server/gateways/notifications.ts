/**
 * Jembatan event pesanan -> Web Push. Semua kegagalan notifikasi ditelan
 * agar alur utama pesanan/pembayaran tidak pernah ikut gagal.
 */
import { logger } from '../logger';
import { storeRepo } from '../store';
import { isWithinQuietHours } from '../../src/lib/quiet-hours';
import { quietHoursEnd } from '../../src/lib/quiet-hours-window';
import {
  deliverPush,
  isPushConfigured,
  type PushNotificationPayload,
} from './push';

export type NotifyResult = {
  configured: boolean;
  sent: number;
  failed: number;
  /** Notifikasi ditahan karena jam tenang penerima. */
  quiet?: boolean;
  /** Notifikasi ditahan DAN dicatat untuk dikirim ulang (false bila antrean gagal). */
  queued?: boolean;
};

const EMPTY: NotifyResult = { configured: false, sent: 0, failed: 0 };

/**
 * Kunci entri antrean ketika penerima sedang jam tenang.
 *
 * Mengembalikan `true` bila notifikasi tercatat untuk dikirim ulang. Tanpa ini
 * notifikasi yang jatuh di jam tenang hilang selamanya — penerima tidak pernah
 * tahu, karena tidak ada yang memberitahunya setelah jam tenang berakhir.
 */
async function queueForLater(
  recipientType: 'admin' | 'customer',
  ref: string,
  payload: PushNotificationPayload,
): Promise<boolean> {
  try {
    const prefs = await storeRepo.getNotificationPreferences(recipientType, ref);
    const end = quietHoursEnd(new Date(), prefs, isWithinQuietHours);
    if (!end) return false;
    await storeRepo.enqueueQuietPush({
      recipient_type: recipientType,
      recipient_ref: ref,
      title: payload.title,
      body: payload.body,
      url: payload.url ?? '/',
      tag: payload.tag?.slice(0, 80) || 'in-torma',
      suppressed_count: 1,
      next_attempt_at: end.toISOString(),
    });
    return true;
  } catch (err) {
    logger.warn('push', {
      msg: 'queue quiet push failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
    return false;
  }
}

/**
 * Apakah penerima sedang dalam jam tenang. Notifikasi uji sengaja **tidak**
 * memakai ini: pengguna menekan tombolnya sendiri, jadi menahannya hanya
 * membingungkan ("kenapa tombol uji tidak mengirim apa pun?").
 */
async function inQuietHours(
  recipientType: 'admin' | 'customer',
  ref: string,
): Promise<boolean> {
  try {
    const prefs = await storeRepo.getNotificationPreferences(recipientType, ref);
    return isWithinQuietHours(new Date(), prefs);
  } catch (err) {
    logger.warn('push', {
      msg: 'read quiet hours failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
    return false;
  }
}

async function sendTo(
  records: Awaited<ReturnType<typeof storeRepo.getPushSubscriptions>>,
  payload: PushNotificationPayload,
): Promise<NotifyResult> {
  try {
    const result = await deliverPush(records, payload);
    if (result.deadEndpoints?.length) {
      await Promise.all(
        result.deadEndpoints.map((endpoint) =>
          storeRepo.deletePushSubscription(endpoint).catch(() => 0),
        ),
      );
    }
    return { configured: result.configured, sent: result.sent, failed: result.failed };
  } catch (err) {
    logger.warn('push', {
      msg: 'notification send failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
    return { ...EMPTY, configured: await isPushConfigured() };
  }
}

/** Kabari seluruh perangkat studio (admin) yang sudah mengaktifkan notifikasi. */
export async function notifyAdmins(payload: PushNotificationPayload): Promise<NotifyResult> {
  if (!(await isPushConfigured())) return EMPTY;
  if (await inQuietHours('admin', 'studio')) {
    const queued = await queueForLater('admin', 'studio', payload);
    return { configured: true, sent: 0, failed: 0, quiet: true, queued };
  }
  try {
    const records = await storeRepo.getPushSubscriptions('admin');
    if (records.length === 0) return { configured: true, sent: 0, failed: 0 };
    return await sendTo(records, payload);
  } catch (err) {
    logger.warn('push', {
      msg: 'load admin subscriptions failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
    return EMPTY;
  }
}

/** Kabari pelanggan tertentu, hanya ke perangkat yang terhubung dengan nomor WA-nya. */
export async function notifyCustomer(
  wa: string,
  payload: PushNotificationPayload,
): Promise<NotifyResult> {
  if (!(await isPushConfigured())) return EMPTY;
  if (await inQuietHours('customer', wa)) {
    const queued = await queueForLater('customer', wa, payload);
    return { configured: true, sent: 0, failed: 0, quiet: true, queued };
  }
  try {
    const records = await storeRepo.getPushSubscriptions('customer', wa);
    if (records.length === 0) return { configured: true, sent: 0, failed: 0 };
    return await sendTo(records, payload);
  } catch (err) {
    logger.warn('push', {
      msg: 'load customer subscriptions failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
    return EMPTY;
  }
}
