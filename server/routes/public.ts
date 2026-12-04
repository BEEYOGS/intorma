/**
 * Public route handlers — dapat diakses tanpa autentikasi.
 * - GET  /api
 * - GET  /api/health
 * - GET  /api/bootstrap
 * - POST /api/promo/validate
 */
import express from 'express';
import { getEnv } from '../env';
import { storeRepo } from '../store';
import { calculatePromoDiscount } from '../../src/lib/pricing';
import { writeLimiter } from '../lib/rate-limit';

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
      time: new Date().toISOString(),
    });
  });

  // Public bootstrap data (privacy-safe)
  app.get('/api/bootstrap', async (_req, res) => {
    const env = getEnv();
    const [activeServices, settings, approvedReviews, orders] = await Promise.all([
      storeRepo.getServices(false),
      storeRepo.getSettings(),
      storeRepo.getReviews(true),
      storeRepo.getOrders(),
    ]);

    const publicActivity = orders
      .filter((o) => o.status !== 'batal')
      .slice(0, 6)
      .map((o) => ({
        id: o.id,
        service: o.service_label,
        status: o.status,
        created_at: o.created_at,
      }));

    res.json({
      services: activeServices,
      settings,
      reviews: approvedReviews,
      activity: publicActivity,
      gateways: {
        midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch,
        midtransEnvironment: env.midtrans.environment,
        driveEnabled: env.driveEnabled,
        waProvider: env.waProvider,
        waConfigured: env.waConfigured,
        siteUrl: env.siteUrl,
        vapidPublicKey: env.vapidPublicKey,
      },
    });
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
