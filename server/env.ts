import 'dotenv/config';
import {
  isWaConfigured,
  midtransConfiguration,
  resolveSiteUrl,
  resolveStudioWaNumber,
  resolveWaProvider,
} from '../src/lib/gateway-config';

export function getEnv() {
  const siteUrl = resolveSiteUrl({
    nextPublicSiteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    viteSiteUrl: process.env.VITE_SITE_URL,
    appUrl: process.env.APP_URL,
    vercelProductionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    vercelUrl: process.env.VERCEL_URL,
  });

  const waProvider = resolveWaProvider({
    waProvider: process.env.WA_PROVIDER,
    fonnteToken: process.env.FONNTE_TOKEN,
    metaToken: process.env.META_WA_TOKEN,
    metaPhoneId: process.env.META_WA_PHONE_ID,
    openwaBaseUrl: process.env.OPENWA_BASE_URL || process.env.OPENWA_URL,
    openwaApiKey: process.env.OPENWA_API_KEY || process.env.OPENWA_KEY,
  });

  const waConfigured = isWaConfigured({
    waProvider: process.env.WA_PROVIDER,
    fonnteToken: process.env.FONNTE_TOKEN,
    metaToken: process.env.META_WA_TOKEN,
    metaPhoneId: process.env.META_WA_PHONE_ID,
    openwaBaseUrl: process.env.OPENWA_BASE_URL || process.env.OPENWA_URL,
    openwaApiKey: process.env.OPENWA_API_KEY || process.env.OPENWA_KEY,
  });

  const midtrans = midtransConfiguration(
    process.env.MIDTRANS_SERVER_KEY,
    process.env.MIDTRANS_IS_PRODUCTION,
  );

  const driveOAuthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_REFRESH_TOKEN?.trim(),
  );
  const driveServiceConfigured = Boolean(
    (process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || process.env.GDRIVE_SERVICE_ACCOUNT?.trim()) &&
      (process.env.GOOGLE_DRIVE_AUTH?.trim().toLowerCase() === 'service_account' ||
        !driveOAuthConfigured),
  );
  const driveFolderId =
    process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() || process.env.GDRIVE_FOLDER?.trim() || '';
  const driveEnabled = Boolean(driveFolderId && (driveOAuthConfigured || driveServiceConfigured));

  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const isVercel = Boolean(process.env.VERCEL);
  const isProduction = process.env.NODE_ENV === 'production';

  const adminSecret =
    (process.env.ADMIN_SECRET || process.env.SESSION_SECRET || '').trim() ||
    'intorma-local-session-key';
  const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
  const adminPasswordEnabled =
    process.env.ADMIN_PASSWORD_ENABLED !== '0' &&
    (Boolean(adminPassword) || !databaseUrl);

  const uploadSecret =
    (process.env.UPLOAD_TOKEN_SECRET || '').trim() || adminSecret;

  const waNumber = resolveStudioWaNumber(
    process.env.NEXT_PUBLIC_WA_NUMBER || process.env.VITE_WA_NUMBER,
  );
  const adminWaNumber = resolveStudioWaNumber(
    process.env.ADMIN_WHATSAPP_NUMBER || process.env.ADMIN_WA || waNumber,
  );

  const vapidPublicKey = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    process.env.VITE_VAPID_PUBLIC_KEY ||
    ''
  ).trim();
  const vapidConfigured = Boolean(vapidPublicKey && process.env.VAPID_PRIVATE_KEY?.trim());

  return {
    siteUrl,
    isVercel,
    isProduction,
    databaseUrl,
    databaseDriver: databaseUrl ? ('neon' as const) : ('local-json' as const),
    adminSecret,
    adminPassword: adminPassword || 'Yogi123Ag',
    adminPasswordEnabled,
    uploadSecret,
    cronSecret: (process.env.CRON_SECRET || '').trim(),
    allowLocalCron: process.env.ALLOW_LOCAL_CRON === '1',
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
    midtrans,
    midtransServerKey: (process.env.MIDTRANS_SERVER_KEY || '').trim(),
    midtransSignatureKey: (process.env.MIDTRANS_SIGNATURE_SECRET_KEY || '').trim(),
    driveEnabled,
    driveAuthMode: driveOAuthConfigured
      ? ('oauth' as const)
      : driveServiceConfigured
        ? ('service_account' as const)
        : ('none' as const),
    driveFolderId,
    vapidPublicKey,
    vapidConfigured,
  };
}
