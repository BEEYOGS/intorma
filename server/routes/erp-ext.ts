/**
 * Route ERP lanjutan (`rekomendasi-api-in-torma.md` §3):
 * - POST /api/integrations/maps/route               (Google Maps Routes + Haversine lokal)
 * - POST /api/integrations/accurate/preview-invoice (Mapper faktur Accurate Online, read-only)
 * - GET  /api/integrations/sla-estimate             (Blood WASM estimasi hari kerja produksi)
 */
import express from 'express';
import { buildAccurateInvoicePayload, isAccurateConfigured } from '../gateways/accurate';
import { computeFieldRoute } from '../gateways/maps-routes';
import { bloodEstimateProductionDays } from '../lib/blood-wasm';
import { checkAdminAnyPermission } from '../lib/middleware';
import { writeLimiter } from '../lib/rate-limit';

export function mountErpExtRoutes(app: express.Express): void {
  app.get('/api/integrations/sla-estimate', async (req, res) => {
    const queue = Number(req.query.queue ?? 0);
    const capacity = Number(req.query.capacity ?? 6);
    const expressFlag = String(req.query.express ?? '') === '1';
    const result = await bloodEstimateProductionDays(queue, capacity, expressFlag);
    return res.json({
      queue: Math.max(0, Math.round(Number.isFinite(queue) ? queue : 0)),
      dailyCapacity: Math.max(1, Math.round(Number.isFinite(capacity) ? capacity : 6)),
      express: expressFlag,
      estimatedDays: result.days,
      engine: result.engine,
    });
  });

  app.post('/api/integrations/maps/route', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, [
      'field:view',
      'order:review',
      'dashboard:all',
    ]);
    if (!auth) return;
    const body = (req.body ?? {}) as {
      origin?: { lat?: unknown; lng?: unknown };
      destination?: { lat?: unknown; lng?: unknown };
    };
    const result = await computeFieldRoute(
      { lat: Number(body.origin?.lat), lng: Number(body.origin?.lng) },
      { lat: Number(body.destination?.lat), lng: Number(body.destination?.lng) },
    );
    if (result.unconfigured) return res.status(503).json(result);
    return res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/integrations/accurate/preview-invoice', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, [
      'settings:manage',
      'order:review',
      'dashboard:all',
    ]);
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const built = buildAccurateInvoicePayload({
      orderCode: String(body.orderCode ?? ''),
      customerName: String(body.customerName ?? ''),
      customerPhone: typeof body.customerPhone === 'string' ? body.customerPhone : undefined,
      transDateIso: String(body.transDateIso ?? new Date().toISOString()),
      itemName: String(body.itemName ?? ''),
      quantity: Number(body.quantity ?? 1),
      unitPrice: Number(body.unitPrice ?? 0),
      discountAmount: Number(body.discountAmount ?? 0),
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    });
    if (!built.ok) return res.status(400).json(built);
    return res.json({
      ok: true,
      configured: isAccurateConfigured(),
      payload: built.payload,
      note: isAccurateConfigured()
        ? 'Kredensial Accurate tersedia; siap dihubungkan ke antrean sinkronisasi.'
        : 'Preview payload valid (ACCURATE_API_TOKEN & ACCURATE_HOST belum diisi).',
    });
  });
}
