/**
 * Kunci VAPID untuk Web Push.
 *
 * Urutan sumber, dari yang paling otoritatif:
 * 1. Variabel lingkungan (`VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`) — bila pemilik
 *    produk ingin memegang kendali penuh atau memutar ulang kunci.
 * 2. Rahasia yang tersimpan di database (`app_settings.vapid_keys`).
 * 3. Dibuat baru dan disimpan — hanya sekali, lalu dipakai selamanya.
 *
 * Langkah 2–3 ada supaya Web Push bisa hidup tanpa menyetel env di Vercel.
 * Kunci harus **stabil**: langganan push yang dibuat browser terikat pada kunci
 * publik saat pendaftaran, jadi kunci yang berubah-ubah akan membuat semua
 * langganan lama gagal (403 dari layanan push).
 *
 * Kunci privat tidak pernah keluar dari server.
 */
import crypto from 'node:crypto';
import { getEnv } from '../env';
import { logger } from '../logger';
import { storeRepo } from '../store';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
  source: 'env' | 'database';
}

const SECRET_KEY = 'vapid_keys';

let cached: VapidKeys | null = null;
let inflight: Promise<VapidKeys | null> | null = null;

function generatePair(): { publicKey: string; privateKey: string } {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    publicKey: ecdh.getPublicKey('base64url'),
    privateKey: ecdh.getPrivateKey('base64url'),
  };
}

function isValidPair(value: unknown): value is { publicKey: string; privateKey: string } {
  if (!value || typeof value !== 'object') return false;
  const pair = value as { publicKey?: unknown; privateKey?: unknown };
  return (
    typeof pair.publicKey === 'string' &&
    pair.publicKey.length >= 40 &&
    typeof pair.privateKey === 'string' &&
    pair.privateKey.length >= 20
  );
}

/** Subjek VAPID wajib `mailto:` atau URL http(s). */
function subjectFor(siteUrl: string): string {
  const configured = (process.env.VAPID_SUBJECT || '').trim();
  if (configured) return configured;
  try {
    return `mailto:admin@${new URL(siteUrl).hostname}`;
  } catch {
    return 'mailto:admin@localhost';
  }
}

async function load(): Promise<VapidKeys | null> {
  const env = getEnv();
  const subject = subjectFor(env.siteUrl);

  // 1. Env menang: perilaku lama tetap utuh dan bisa dipakai untuk rotasi kunci.
  if (env.vapidConfigured) {
    return {
      publicKey: env.vapidPublicKey,
      privateKey: env.vapidPrivateKey,
      subject,
      source: 'env',
    };
  }

  // 2–3. Stabil lewat database.
  try {
    const raw = await storeRepo.getOrCreateSecret(SECRET_KEY, () =>
      JSON.stringify(generatePair()),
    );
    const parsed: unknown = JSON.parse(raw);
    if (!isValidPair(parsed)) {
      logger.warn('push', { msg: 'stored vapid keys invalid', fields: { key: SECRET_KEY } });
      return null;
    }
    return {
      publicKey: parsed.publicKey,
      privateKey: parsed.privateKey,
      subject,
      source: 'database',
    };
  } catch (err) {
    logger.warn('push', {
      msg: 'vapid key provisioning failed',
      fields: { error: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
    });
    return null;
  }
}

/**
 * Kunci VAPID yang aktif, atau `null` bila tidak bisa disiapkan.
 * Hasil di-cache per proses; pemanggilan bersamaan berbagi satu promise.
 */
export async function resolveVapidKeys(): Promise<VapidKeys | null> {
  if (cached) return cached;
  if (!inflight) {
    inflight = load()
      .then((keys) => {
        if (keys) cached = keys;
        return keys;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Dipakai tes untuk memaksa pembacaan ulang. */
export function resetVapidCache(): void {
  cached = null;
  inflight = null;
}
