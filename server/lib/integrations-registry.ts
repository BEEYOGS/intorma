/**
 * Registri & uji koneksi jujur untuk Integration Center (`/admin/integrations`),
 * mengacu pada `rekomendasi-api-in-torma.md`.
 *
 * Prinsip ketat:
 * - Tidak pernah mengembalikan nilai secret/key — hanya boolean keberadaan env var.
 * - Tidak pernah memalsukan status `connected` untuk provider yang belum dikonfigurasi.
 */
import { getEnv } from '../env';
import { isPushConfigured } from '../gateways/push';
import { lookupWhatsAppStatus } from '../gateways/whatsapp';
import { storeRepo } from '../store';

export type IntegrationStatus = 'connected' | 'degraded' | 'error' | 'unconfigured';
export type IntegrationCategory =
  | 'core'
  | 'messaging'
  | 'payment'
  | 'storage'
  | 'shipping'
  | 'email'
  | 'ocr'
  | 'observability';

export interface IntegrationProviderItem {
  id: string;
  name: string;
  category: IntegrationCategory;
  priority: 'active' | 'P0' | 'P1' | 'P2';
  status: IntegrationStatus;
  configured: boolean;
  summary: string;
  requiredEnv: string[];
  presentEnv: string[];
  missingEnv: string[];
  latencyMs: number | null;
  testable: boolean;
  detail?: string;
}

export interface IntegrationTestResult {
  ok: boolean;
  provider: string;
  status: IntegrationStatus;
  latencyMs: number;
  message: string;
  checkedAt: string;
}

function checkEnvPresence(keys: string[]): { presentEnv: string[]; missingEnv: string[] } {
  const presentEnv: string[] = [];
  const missingEnv: string[] = [];
  for (const key of keys) {
    const val = (process.env[key] ?? '').trim();
    if (val) presentEnv.push(key);
    else missingEnv.push(key);
  }
  return { presentEnv, missingEnv };
}

function makeUnconfigured(
  spec: Pick<IntegrationProviderItem, 'id' | 'name' | 'category' | 'priority' | 'summary' | 'requiredEnv'>,
): IntegrationProviderItem {
  const { presentEnv, missingEnv } = checkEnvPresence(spec.requiredEnv);
  const configured = missingEnv.length === 0;
  return {
    ...spec,
    status: configured ? 'degraded' : 'unconfigured',
    configured,
    presentEnv,
    missingEnv,
    latencyMs: null,
    testable: true,
    detail: configured
      ? 'Environment tersedia, namun adapter produksi belum diaktifkan di runtime ini.'
      : `Belum dikonfigurasi (${missingEnv.join(', ')} belum diisi).`,
  };
}

export async function buildIntegrationProviders(): Promise<IntegrationProviderItem[]> {
  const env = getEnv();
  const [dbHealth, waStatus, pushConfigured, pushSubscriptions] = await Promise.all([
    storeRepo.checkHealth(),
    lookupWhatsAppStatus(),
    isPushConfigured(),
    storeRepo.countPushSubscriptions('admin').catch(() => 0),
  ]);

  const gowaSession = waStatus.sessionStatus?.toLowerCase() ?? '';
  const waConnected = Boolean(
    waStatus.configured &&
      waStatus.reachable &&
      (!gowaSession ||
        ['connected', 'open', 'online', 'authenticated', 'ready', 'true'].includes(gowaSession)),
  );
  const waStatusLabel: IntegrationStatus = !waStatus.configured
    ? 'unconfigured'
    : waConnected
      ? 'connected'
      : waStatus.reachable
        ? 'degraded'
        : 'error';

  const midtransStatus: IntegrationStatus = !env.midtrans.enabled
    ? 'unconfigured'
    : env.midtrans.mismatch
      ? 'degraded'
      : 'connected';

  const driveStatus: IntegrationStatus = env.driveEnabled ? 'connected' : 'unconfigured';

  const dbEnv = checkEnvPresence(['DATABASE_URL']);
  const midtransEnv = checkEnvPresence(['MIDTRANS_SERVER_KEY', 'MIDTRANS_CLIENT_KEY']);
  const waEnv = checkEnvPresence(
    env.waProvider === 'gowa'
      ? ['GOWA_BASE_URL', 'GOWA_USERNAME', 'GOWA_PASSWORD']
      : env.waProvider === 'cloud'
        ? ['META_WA_TOKEN', 'META_WA_PHONE_ID']
        : env.waProvider === 'fonnte'
          ? ['FONNTE_TOKEN']
          : ['OPENWA_BASE_URL', 'OPENWA_API_KEY'],
  );
  const driveEnv = checkEnvPresence(['GOOGLE_DRIVE_FOLDER_ID']);
  const vapidEnv = checkEnvPresence(['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY']);

  return [
    {
      id: 'postgres',
      name: dbHealth.driver === 'postgres' ? 'PostgreSQL / Neon Database' : 'Penyimpanan Lokal JSON',
      category: 'core',
      priority: 'active',
      status: dbHealth.ok ? (dbHealth.driver === 'postgres' ? 'connected' : 'degraded') : 'error',
      configured: dbHealth.driver === 'postgres',
      summary:
        dbHealth.driver === 'postgres'
          ? 'Basis data transaksional utama untuk pesanan, inbox, HR, dan audit.'
          : 'Berjalan di mode lokal JSON tanpa DATABASE_URL (khusus dev/uji).',
      requiredEnv: ['DATABASE_URL'],
      presentEnv: dbEnv.presentEnv,
      missingEnv: dbEnv.missingEnv,
      latencyMs: dbHealth.latencyMs,
      testable: true,
      detail: dbHealth.ok
        ? `Driver ${dbHealth.driver} merespons dalam ${dbHealth.latencyMs} ms.`
        : 'Pemeriksaan kesehatan basis data gagal.',
    },
    {
      id: 'midtrans',
      name: 'Midtrans Snap & Core API',
      category: 'payment',
      priority: 'active',
      status: midtransStatus,
      configured: env.midtrans.enabled,
      summary: 'Gateway pembayaran QRIS, Virtual Account, dan e-wallet otomatis.',
      requiredEnv: ['MIDTRANS_SERVER_KEY', 'MIDTRANS_CLIENT_KEY'],
      presentEnv: midtransEnv.presentEnv,
      missingEnv: midtransEnv.missingEnv,
      latencyMs: null,
      testable: true,
      detail: !env.midtrans.enabled
        ? 'MIDTRANS_SERVER_KEY belum dikonfigurasi.'
        : env.midtrans.mismatch
          ? `Mode environment (${env.midtrans.environment}) tidak cocok dengan prefix kunci (${env.midtrans.keyEnvironment}).`
          : `Mode ${env.midtrans.environment} siap${env.midtransClientKeyConfigured ? ' (client key terpasang).' : ' (client key belum diisi).'}`,
    },
    {
      id: 'gowa',
      name: `WhatsApp Gateway (${env.waProvider.toUpperCase()})`,
      category: 'messaging',
      priority: 'active',
      status: waStatusLabel,
      configured: waStatus.configured,
      summary: 'Bridge WhatsApp aktif untuk pesan dua arah, media, reaksi, dan webhook inbox.',
      requiredEnv:
        env.waProvider === 'gowa'
          ? ['GOWA_BASE_URL', 'GOWA_USERNAME', 'GOWA_PASSWORD']
          : env.waProvider === 'cloud'
            ? ['META_WA_TOKEN', 'META_WA_PHONE_ID']
            : env.waProvider === 'fonnte'
              ? ['FONNTE_TOKEN']
              : ['OPENWA_BASE_URL', 'OPENWA_API_KEY'],
      presentEnv: waEnv.presentEnv,
      missingEnv: waEnv.missingEnv,
      latencyMs: waStatus.configured ? waStatus.latencyMs : null,
      testable: true,
      detail: waStatus.error
        ? waStatus.error
        : waStatus.sessionStatus
          ? `Sesi: ${waStatus.sessionStatus}${waStatus.device ? ` · ${waStatus.device}` : ''}`
          : waConnected
            ? 'Gateway merespons normal.'
            : 'Gateway belum terhubung.',
    },
    {
      id: 'google_drive',
      name: 'Google Drive Storage',
      category: 'storage',
      priority: 'active',
      status: driveStatus,
      configured: env.driveEnabled,
      summary: 'Penyimpanan file desain cetak & lampiran pelanggan terintegrasi.',
      requiredEnv: ['GOOGLE_DRIVE_FOLDER_ID'],
      presentEnv: driveEnv.presentEnv,
      missingEnv: driveEnv.missingEnv,
      latencyMs: null,
      testable: true,
      detail: env.driveEnabled
        ? `Mode autentikasi: ${env.driveAuthMode}.`
        : 'Kredensial Google Drive atau folder tujuan belum dikonfigurasi.',
    },
    {
      id: 'web_push',
      name: 'Web Push (VAPID)',
      category: 'messaging',
      priority: 'active',
      status: pushConfigured ? 'connected' : 'unconfigured',
      configured: pushConfigured,
      summary: 'Notifikasi browser waktu nyata untuk admin dan pelanggan.',
      requiredEnv: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'],
      presentEnv: vapidEnv.presentEnv,
      missingEnv: vapidEnv.missingEnv,
      latencyMs: null,
      testable: true,
      detail: pushConfigured
        ? `${pushSubscriptions} langganan admin aktif.`
        : 'Kunci VAPID belum diisi di environment.',
    },
    makeUnconfigured({
      id: 'biteship',
      name: 'Biteship Ongkir & Tracking',
      category: 'shipping',
      priority: 'P0',
      summary:
        'Adapter cek ongkir & tracking sudah siap (berat volumetrik Blood WASM aktif) — isi BITESHIP_API_KEY untuk live.',
      requiredEnv: ['BITESHIP_API_KEY'],
    }),
    makeUnconfigured({
      id: 'meta_cloud_wa',
      name: 'WhatsApp Business Cloud API',
      category: 'messaging',
      priority: 'P0',
      summary:
        'Builder template resmi (order, lunas, siap ambil, resi) siap — isi env Meta Cloud untuk aktif.',
      requiredEnv: ['META_WA_TOKEN', 'META_WA_PHONE_ID', 'META_WA_APP_SECRET'],
    }),
    makeUnconfigured({
      id: 'cloudflare_r2',
      name: 'Cloudflare R2 Object Storage',
      category: 'storage',
      priority: 'P1',
      summary:
        'Adapter SigV4 presigned URL siap (tanpa kompresi file master cetak) — isi env R2 untuk aktif.',
      requiredEnv: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'],
    }),
    makeUnconfigured({
      id: 'resend',
      name: 'Resend Transactional Email',
      category: 'email',
      priority: 'P1',
      summary:
        'Adapter email invoice/notifikasi dengan sanitasi HTML siap — isi RESEND_API_KEY & RESEND_FROM_EMAIL.',
      requiredEnv: ['RESEND_API_KEY', 'RESEND_FROM_EMAIL'],
    }),
    makeUnconfigured({
      id: 'google_cloud_vision',
      name: 'Google Cloud Vision OCR',
      category: 'ocr',
      priority: 'P2',
      summary:
        'Adapter OCR + parser draft roster jersey (wajib review operator) siap — isi GOOGLE_VISION_API_KEY.',
      requiredEnv: ['GOOGLE_VISION_API_KEY'],
    }),
    makeUnconfigured({
      id: 'sentry',
      name: 'Sentry Error Monitoring',
      category: 'observability',
      priority: 'P2',
      summary:
        'Adapter Envelope API ringan siap (auto-redaksi secret/token) — isi SENTRY_DSN untuk live.',
      requiredEnv: ['SENTRY_DSN'],
    }),
    makeUnconfigured({
      id: 'google_maps_routes',
      name: 'Google Maps Routes API',
      category: 'shipping',
      priority: 'P2',
      summary:
        'Estimasi jarak tim lapangan siap (fallback Haversine lokal tersedia) — isi GOOGLE_MAPS_API_KEY.',
      requiredEnv: ['GOOGLE_MAPS_API_KEY'],
    }),
    makeUnconfigured({
      id: 'accurate_online',
      name: 'Accurate Online Accounting',
      category: 'core',
      priority: 'P2',
      summary:
        'Mapper faktur penjualan siap (in.torma tetap single source of truth) — isi env Accurate.',
      requiredEnv: ['ACCURATE_API_TOKEN', 'ACCURATE_HOST'],
    }),
    makeUnconfigured({
      id: 'posthog',
      name: 'PostHog Product Analytics',
      category: 'observability',
      priority: 'P2',
      summary:
        'Sanitizer event tanpa PII siap untuk funnel pesanan — isi POSTHOG_API_KEY untuk live.',
      requiredEnv: ['POSTHOG_API_KEY'],
    }),
    makeUnconfigured({
      id: 'cloudinary',
      name: 'Cloudinary Preview Media',
      category: 'storage',
      priority: 'P2',
      summary:
        'Builder URL preview terpisah dari master cetak siap — isi CLOUDINARY_CLOUD_NAME.',
      requiredEnv: ['CLOUDINARY_CLOUD_NAME'],
    }),
  ];
}

export async function testIntegrationProvider(providerId: string): Promise<IntegrationTestResult | null> {
  const startedAt = Date.now();
  const checkedAt = new Date().toISOString();
  const id = String(providerId ?? '').trim().toLowerCase();
  const env = getEnv();

  if (id === 'postgres') {
    const db = await storeRepo.checkHealth();
    return {
      ok: db.ok,
      provider: 'postgres',
      status: db.ok ? (db.driver === 'postgres' ? 'connected' : 'degraded') : 'error',
      latencyMs: db.latencyMs,
      message: db.ok
        ? db.driver === 'postgres'
          ? `Koneksi PostgreSQL sehat (${db.latencyMs} ms).`
          : `Berjalan di penyimpanan lokal JSON (${db.latencyMs} ms). Isi DATABASE_URL untuk produksi.`
        : 'Koneksi basis data gagal.',
      checkedAt,
    };
  }

  if (id === 'gowa' || id === 'whatsapp') {
    const wa = await lookupWhatsAppStatus();
    const session = wa.sessionStatus?.toLowerCase() ?? '';
    const connected = Boolean(
      wa.configured &&
        wa.reachable &&
        (!session || ['connected', 'open', 'online', 'authenticated', 'ready', 'true'].includes(session)),
    );
    return {
      ok: connected,
      provider: 'gowa',
      status: !wa.configured ? 'unconfigured' : connected ? 'connected' : wa.reachable ? 'degraded' : 'error',
      latencyMs: wa.latencyMs || Date.now() - startedAt,
      message: !wa.configured
        ? wa.error || 'Provider WhatsApp belum dikonfigurasi.'
        : connected
          ? `Provider ${wa.provider.toUpperCase()} terhubung${wa.sessionStatus ? ` (${wa.sessionStatus})` : ''}.`
          : wa.error || `Provider ${wa.provider.toUpperCase()} merespons namun status sesi belum terhubung (${wa.sessionStatus ?? 'unknown'}).`,
      checkedAt,
    };
  }

  if (id === 'midtrans') {
    if (!env.midtrans.enabled) {
      return {
        ok: false,
        provider: 'midtrans',
        status: 'unconfigured',
        latencyMs: Date.now() - startedAt,
        message: 'MIDTRANS_SERVER_KEY belum dikonfigurasi.',
        checkedAt,
      };
    }
    const base = env.midtrans.environment === 'production'
      ? 'https://api.midtrans.com'
      : 'https://api.sandbox.midtrans.com';
    const auth = Buffer.from(`${env.midtransServerKey}:`).toString('base64');
    try {
      const response = await fetch(`${base}/v2/intorma-health-check/status`, {
        headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      const latencyMs = Date.now() - startedAt;
      // 404 pada order dummy menandakan kredensial diterima oleh API Midtrans; 401 berarti key ditolak.
      const accepted = response.status === 404 || response.status === 200;
      return {
        ok: accepted && !env.midtrans.mismatch,
        provider: 'midtrans',
        status: response.status === 401 ? 'error' : env.midtrans.mismatch ? 'degraded' : accepted ? 'connected' : 'degraded',
        latencyMs,
        message:
          response.status === 401
            ? 'MIDTRANS_SERVER_KEY ditolak (HTTP 401).'
            : env.midtrans.mismatch
              ? `Autentikasi merespons (HTTP ${response.status}), tetapi mode environment tidak cocok dengan prefix key.`
              : accepted
                ? `Midtrans ${env.midtrans.environment} merespons valid (${latencyMs} ms).`
                : `Midtrans mengembalikan HTTP ${response.status}.`,
        checkedAt,
      };
    } catch (error) {
      return {
        ok: false,
        provider: 'midtrans',
        status: 'error',
        latencyMs: Date.now() - startedAt,
        message: error instanceof Error ? `Gagal menghubungi Midtrans: ${error.message}` : 'Gagal menghubungi Midtrans.',
        checkedAt,
      };
    }
  }

  if (id === 'google_drive') {
    return {
      ok: env.driveEnabled,
      provider: 'google_drive',
      status: env.driveEnabled ? 'connected' : 'unconfigured',
      latencyMs: Date.now() - startedAt,
      message: env.driveEnabled
        ? `Konfigurasi Google Drive lengkap (${env.driveAuthMode}).`
        : 'GOOGLE_DRIVE_FOLDER_ID atau kredensial OAuth/Service Account belum lengkap.',
      checkedAt,
    };
  }

  if (id === 'web_push') {
    const ok = await isPushConfigured();
    const count = await storeRepo.countPushSubscriptions('admin').catch(() => 0);
    return {
      ok,
      provider: 'web_push',
      status: ok ? 'connected' : 'unconfigured',
      latencyMs: Date.now() - startedAt,
      message: ok
        ? `VAPID aktif dengan ${count} langganan perangkat admin.`
        : 'Kunci VAPID belum diisi di environment.',
      checkedAt,
    };
  }

  const all = await buildIntegrationProviders();
  const item = all.find((p) => p.id === id);
  if (!item) return null;
  return {
    ok: false,
    provider: item.id,
    status: item.status,
    latencyMs: Date.now() - startedAt,
    message: item.configured
      ? `${item.name}: environment tersedia, adapter koneksi runtime belum diimplementasikan.`
      : `${item.name} belum dikonfigurasi (${item.missingEnv.join(', ')} kosong).`,
    checkedAt,
  };
}
