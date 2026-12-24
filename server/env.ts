import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import {
  isWaConfigured,
  midtransConfiguration,
  resolveSiteUrl,
  resolveStudioWaNumber,
  resolveWaProvider,
} from '../src/lib/gateway-config';

const EPHEMERAL_ADMIN_SECRET = crypto.randomBytes(32).toString('hex');

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

let cachedDevVapid: VapidKeyPair | null | undefined;

/**
 * Web Push butuh pasangan VAPID yang stabil. Di production wajib lewat env.
 * Untuk pengembangan lokal, kunci dibuat sekali dan disimpan di .data supaya
 * langganan browser tetap valid setelah server restart.
 */
function resolveDevVapidKeys(): VapidKeyPair | null {
  if (cachedDevVapid !== undefined) return cachedDevVapid;
  cachedDevVapid = null;
  if (process.env.NODE_ENV === 'production') return null;

  const file = path.join(process.cwd(), '.data', 'vapid-keys.json');
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8')) as Partial<VapidKeyPair>;
      if (typeof parsed.publicKey === 'string' && typeof parsed.privateKey === 'string' && parsed.publicKey && parsed.privateKey) {
        cachedDevVapid = { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
        return cachedDevVapid;
      }
    }
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    const keys: VapidKeyPair = {
      publicKey: ecdh.getPublicKey('base64url'),
      privateKey: ecdh.getPrivateKey('base64url'),
    };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(keys, null, 2), { mode: 0o600 });
    cachedDevVapid = keys;
    return cachedDevVapid;
  } catch {
    return null;
  }
}

export function getEnv() {
  const siteUrl = resolveSiteUrl({
    nextPublicSiteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    viteSiteUrl: process.env.VITE_SITE_URL,
    appUrl: process.env.APP_URL,
    vercelProductionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    vercelUrl: process.env.VERCEL_URL,
  });

  const gowaBaseUrl = (process.env.GOWA_BASE_URL || process.env.GOWA_URL || '').trim().replace(/\/+$/, '');
  const gowaUsername = (process.env.GOWA_USERNAME || process.env.GOWA_USER || '').trim();
  const gowaPassword = (process.env.GOWA_PASSWORD || process.env.GOWA_PASS || '').trim();
  const gowaDeviceId = (process.env.GOWA_DEVICE_ID || '').trim();

  const waProvider = resolveWaProvider({
    waProvider: process.env.WA_PROVIDER,
    fonnteToken: process.env.FONNTE_TOKEN,
    metaToken: process.env.META_WA_TOKEN,
    metaPhoneId: process.env.META_WA_PHONE_ID,
    openwaBaseUrl: process.env.OPENWA_BASE_URL || process.env.OPENWA_URL,
    openwaApiKey: process.env.OPENWA_API_KEY || process.env.OPENWA_KEY,
    gowaBaseUrl,
    gowaUsername,
    gowaPassword,
  });

  const waConfigured = isWaConfigured({
    waProvider: process.env.WA_PROVIDER,
    fonnteToken: process.env.FONNTE_TOKEN,
    metaToken: process.env.META_WA_TOKEN,
    metaPhoneId: process.env.META_WA_PHONE_ID,
    openwaBaseUrl: process.env.OPENWA_BASE_URL || process.env.OPENWA_URL,
    openwaApiKey: process.env.OPENWA_API_KEY || process.env.OPENWA_KEY,
    gowaBaseUrl,
    gowaUsername,
    gowaPassword,
  });

  const midtrans = midtransConfiguration(
    process.env.MIDTRANS_SERVER_KEY,
    process.env.MIDTRANS_IS_PRODUCTION,
  );
  const midtransClientKey = (
    process.env.MIDTRANS_CLIENT_KEY ||
    process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ||
    ''
  ).trim();

  const requestedDriveAuth = (process.env.GOOGLE_DRIVE_AUTH || '').trim().toLowerCase();
  const driveOAuthReady = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_REFRESH_TOKEN?.trim(),
  );
  const driveServiceReady = Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || process.env.GDRIVE_SERVICE_ACCOUNT?.trim(),
  );

  let driveAuthMode: 'oauth' | 'service_account' | 'none' = 'none';
  if (requestedDriveAuth === 'service_account') {
    driveAuthMode = driveServiceReady ? 'service_account' : driveOAuthReady ? 'oauth' : 'none';
  } else if (requestedDriveAuth === 'oauth') {
    driveAuthMode = driveOAuthReady ? 'oauth' : driveServiceReady ? 'service_account' : 'none';
  } else {
    driveAuthMode = driveOAuthReady ? 'oauth' : driveServiceReady ? 'service_account' : 'none';
  }

  const driveFolderId =
    process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() || process.env.GDRIVE_FOLDER?.trim() || '';
  const driveEnabled = Boolean(driveFolderId && driveAuthMode !== 'none');

  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const isVercel = Boolean(process.env.VERCEL);
  const isProduction = process.env.NODE_ENV === 'production';

  const configuredAdminSecret = (process.env.ADMIN_SECRET || process.env.SESSION_SECRET || '').trim();
  // Tanpa secret tetap, token admin hanya valid di proses yang menandatanganinya.
  // Di produksi/serverless itu berarti login tampak berhasil lalu langsung ditolak.
  const adminSecret = configuredAdminSecret || EPHEMERAL_ADMIN_SECRET;
  const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
  const adminPasswordEnabled = process.env.ADMIN_PASSWORD_ENABLED !== '0';

  const uploadSecret =
    (process.env.UPLOAD_TOKEN_SECRET || '').trim() || adminSecret;

  const parsedDailyCapacity = Number(process.env.STUDIO_DAILY_CAPACITY);
  const studioDailyCapacity =
    Number.isFinite(parsedDailyCapacity) && parsedDailyCapacity >= 1 && parsedDailyCapacity <= 100
      ? Math.round(parsedDailyCapacity)
      : 6;

  const waNumber = resolveStudioWaNumber(
    process.env.NEXT_PUBLIC_WA_NUMBER || process.env.VITE_WA_NUMBER,
  );
  const adminWaNumber = resolveStudioWaNumber(
    process.env.ADMIN_WHATSAPP_NUMBER || process.env.ADMIN_WA || waNumber,
  );

  const configuredVapidPublicKey = (
    process.env.VAPID_PUBLIC_KEY ||
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    process.env.VITE_VAPID_PUBLIC_KEY ||
    ''
  ).trim();
  const configuredVapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const devVapid =
    !configuredVapidPublicKey || !configuredVapidPrivateKey ? resolveDevVapidKeys() : null;
  const vapidPublicKey = configuredVapidPublicKey || devVapid?.publicKey || '';
  const vapidPrivateKey = configuredVapidPrivateKey || devVapid?.privateKey || '';
  const vapidSubject =
    (process.env.VAPID_SUBJECT || '').trim() ||
    `mailto:admin@${new URL(siteUrl).hostname}`;
  const vapidConfigured = Boolean(vapidPublicKey && vapidPrivateKey);

  return {
    siteUrl,
    isVercel,
    isProduction,
    databaseUrl,
    databaseDriver: databaseUrl ? ('postgres' as const) : ('local-json' as const),
    adminSecret,
    adminSecretEphemeral: !configuredAdminSecret,
    adminPassword,
    adminPasswordEnabled,
    uploadSecret,
    cronSecret: (process.env.CRON_SECRET || '').trim(),
    allowLocalCron: process.env.ALLOW_LOCAL_CRON === '1',
    studioDailyCapacity,
    waNumber,
    adminWaNumber,
    waProvider,
    waConfigured,
    fonnteToken: (process.env.FONNTE_TOKEN || '').trim(),
    waWebhookSecret: (process.env.WA_WEBHOOK_SECRET || process.env.OPENWA_WEBHOOK_SECRET || '').trim(),
    metaWaToken: (process.env.META_WA_TOKEN || '').trim(),
    metaWaPhoneId: (process.env.META_WA_PHONE_ID || '').trim(),
    metaWaVersion: (process.env.META_WA_VERSION || 'v25.0').trim(),
    metaWaVerifyToken: (process.env.META_WA_VERIFY_TOKEN || '').trim(),
    metaWaAppSecret: (process.env.META_WA_APP_SECRET || '').trim(),
    openwaBaseUrl: (process.env.OPENWA_BASE_URL || process.env.OPENWA_URL || '').trim().replace(/\/+$/, ''),
    openwaApiKey: (process.env.OPENWA_API_KEY || process.env.OPENWA_KEY || '').trim(),
    openwaSession: (process.env.OPENWA_SESSION || 'intorma').trim(),
    gowaBaseUrl,
    gowaUsername,
    gowaPassword,
    gowaDeviceId,
    midtrans,
    midtransClientKey,
    midtransClientKeyConfigured: Boolean(midtransClientKey),
    midtransServerKey: (process.env.MIDTRANS_SERVER_KEY || '').trim(),
    midtransSignatureKey: (process.env.MIDTRANS_SIGNATURE_SECRET_KEY || '').trim(),
    driveEnabled,
    driveAuthMode,
    driveFolderId,
    vapidPublicKey,
    vapidPrivateKey,
    vapidSubject,
    vapidConfigured,
  };
}
