/**
 * Public route handlers — dapat diakses tanpa autentikasi.
 * - GET  /api
 * - GET  /api/health
 * - GET  /api/bootstrap
 * - POST /api/promo/validate
 */
import express from 'express';
import { getEnv } from '../env';
import { logger } from '../logger';
import { getPushConfigState } from '../gateways/push';
import { storeRepo } from '../store';
import { configRepo } from '../lib/config-store';
import { studioCapacity } from '../../src/lib/capacity';
import { calculatePromoDiscount } from '../../src/lib/pricing';
import { writeLimiter } from '../lib/rate-limit';

/** Metadata artefak yang sedang berjalan; konstanta diisi plugin Vite. */
function buildMeta() {
  const version =
    typeof __BUILD_VERSION__ === 'string'
      ? __BUILD_VERSION__
      : process.env.npm_package_version || '0.0.0';
  const commit =
    typeof __BUILD_COMMIT__ === 'string'
      ? __BUILD_COMMIT__
      : (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 8) || 'lokal';
  return {
    bundler: 'vite',
    version,
    commit,
    builtAt: typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : null,
    mode: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    node: process.version,
    uptimeSec: Math.round(process.uptime()),
  };
}

export function mountPublicRoutes(app: express.Express): void {
  // API root
  app.get('/api', (_req, res) => {
    res.json({ ok: true, name: 'in.torma api', status: 'ready' });
  });

  // Health probe
  app.get('/api/health', async (_req, res) => {
    const env = getEnv();
    const db = await storeRepo.checkHealth();
    res.status(db.ok ? 200 : 503).json({
      ok: db.ok,
      db: db.driver,
      latencyMs: db.latencyMs,
      gateways: {
        midtrans: env.midtrans.enabled,
        midtransEnv: env.midtrans.environment,
        wa: env.waConfigured,
        waProvider: env.waProvider,
        drive: env.driveEnabled,
      },
      build: buildMeta(),
      time: new Date().toISOString(),
    });
  });

  // Public bootstrap data (privacy-safe) — cached in-memory + Edge CDN SWR
  // agar halaman tidak menunggu belasan query Postgres setiap kali dibuka.
  let bootstrapCache: { at: number; body: Record<string, unknown> } | null = null;
  let bootstrapInFlight: Promise<Record<string, unknown>> | null = null;

  app.get('/api/bootstrap', async (_req, res) => {
    const now = Date.now();
    if (bootstrapCache && now - bootstrapCache.at < 30_000) {
      res.set('cache-control', 'public, max-age=15, s-maxage=60, stale-while-revalidate=300');
      return res.json(bootstrapCache.body);
    }
    if (!bootstrapInFlight) {
      bootstrapInFlight = (async () => {
        const env = getEnv();
        const [
          activeServices,
          settings,
          approvedReviews,
          orders,
          dpMinCfg,
          slaWarnCfg,
          slaCritCfg,
          revQuotaCfg,
          quietStartCfg,
          quietEndCfg,
          pushState,
        ] = await Promise.all([
          storeRepo.getServices(false),
          storeRepo.getSettings(),
          storeRepo.getReviews(true),
          storeRepo.getOrders(),
          configRepo.resolveValue('billing.dp_min_percent').catch(() => null),
          configRepo.resolveValue('order.sla_warning_hours').catch(() => null),
          configRepo.resolveValue('order.sla_critical_hours').catch(() => null),
          configRepo.resolveValue('design.default_revision_quota').catch(() => null),
          configRepo.resolveValue('notifications.quiet_hours_start').catch(() => null),
          configRepo.resolveValue('notifications.quiet_hours_end').catch(() => null),
          getPushConfigState(),
        ]);

        const numOr = (val: unknown, fallback: number): number => {
          const n = Number(val);
          return Number.isFinite(n) ? n : fallback;
        };
        const strOr = (val: unknown, fallback: string): string =>
          typeof val === 'string' && val.trim() ? val.trim() : fallback;

        const publicActivity = orders
          .filter((o) => o.status !== 'batal')
          .slice(0, 6)
          .map((o) => ({
            id: o.id,
            service: o.service_label,
            status: o.status,
            created_at: o.created_at,
          }));

        const body = {
          services: activeServices,
          settings,
          reviews: approvedReviews,
          activity: publicActivity,
          policies: {
            dpMinPercent: numOr(dpMinCfg?.value, 50),
            slaWarningHours: numOr(slaWarnCfg?.value, 48),
            slaCriticalHours: numOr(slaCritCfg?.value, 12),
            defaultRevisionQuota: numOr(revQuotaCfg?.value, 2),
            quietHoursStart: strOr(quietStartCfg?.value, '22:00'),
            quietHoursEnd: strOr(quietEndCfg?.value, '07:00'),
          },
          gateways: {
            midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch,
            midtransEnvironment: env.midtrans.environment,
            driveEnabled: env.driveEnabled,
            waProvider: env.waProvider,
            waConfigured: env.waConfigured,
            siteUrl: env.siteUrl,
            vapidPublicKey: pushState.publicKey,
          },
        };
        bootstrapCache = { at: Date.now(), body };
        return body;
      })().finally(() => {
        bootstrapInFlight = null;
      });
    }
    const body = await bootstrapInFlight;
    res.set('cache-control', 'public, max-age=15, s-maxage=60, stale-while-revalidate=300');
    res.json(body);
  });

  // Beban studio untuk konsol admin (agregat, tanpa data pribadi).
  app.get('/api/studio/capacity', async (_req, res) => {
    try {
      const env = getEnv();
      const [orders, capacityCfg] = await Promise.all([
        storeRepo.getOrders(),
        configRepo.resolveValue('production.daily_capacity').catch(() => null),
      ]);
      const cfgDaily = Number(capacityCfg?.value);
      const dailyCapacity =
        capacityCfg && capacityCfg.source !== 'system_default' && Number.isFinite(cfgDaily) && cfgDaily >= 1
          ? Math.round(cfgDaily)
          : env.studioDailyCapacity;
      const capacity = studioCapacity(orders, {
        now: new Date(),
        dailyCapacity,
      });
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=240');
      res.json({ capacity, dailyCapacity });
    } catch (error) {
      logger.warn('studio-capacity', {
        msg: 'gagal menghitung kapasitas',
        fields: { error: error instanceof Error ? error.message.slice(0, 160) : 'unknown' },
      });
      res.status(500).json({ error: 'Kapasitas studio belum bisa dihitung.' });
    }
  });

  // Validate promo code
  app.post('/api/promo/validate', writeLimiter(), async (req, res) => {
    const { code, subtotal } = req.body ?? {};
    const normalized = String(code ?? '').trim().toUpperCase();
    if (!normalized) {
      return res.status(400).json({ valid: false, error: 'Masukkan kode promo.' });
    }
    const promo = await storeRepo.findPromoByCode(normalized);
    const result = calculatePromoDiscount(promo, Number(subtotal ?? 0));
    if (result.error) {
      return res.status(400).json({ valid: false, error: result.error });
    }
    res.json({
      valid: true,
      promo: {
        code: promo!.code,
        description: promo!.description,
        type: promo!.type,
        value: promo!.value,
      },
      discount: result.discount,
    });
  });
}
