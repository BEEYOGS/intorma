/**
 * Route ongkir & pelacakan resi (Biteship API + berat volumetrik Blood WASM).
 * - GET  /api/shipping/status
 * - POST /api/shipping/rates
 * - GET  /api/shipping/track/:courier/:waybill  (admin only)
 */
import express from 'express';
import {
  getBiteshipOriginPostalCode,
  isBiteshipConfigured,
  lookupBiteshipRates,
  trackBiteshipWaybill,
} from '../gateways/biteship';
import { bloodChargeableWeightGrams } from '../lib/blood-wasm';
import { checkAdminAnyPermission } from '../lib/middleware';
import { writeLimiter } from '../lib/rate-limit';

export function mountShippingRoutes(app: express.Express): void {
  app.get('/api/shipping/status', async (_req, res) => {
    const sample = await bloodChargeableWeightGrams(100, 0, 0, 0);
    res.json({
      configured: isBiteshipConfigured(),
      provider: 'biteship',
      originPostalConfigured: getBiteshipOriginPostalCode().length === 5,
      weightEngine: sample.engine,
    });
  });

  app.post('/api/shipping/rates', writeLimiter(), async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const destinationPostalCode = String(body.destinationPostalCode ?? '').replace(/\D+/g, '');
    const originPostalCode = String(body.originPostalCode ?? '').replace(/\D+/g, '') || undefined;
    const actualWeightGrams = Number(body.weightGrams ?? body.actualWeightGrams ?? 0);
    const lengthCm = Number(body.lengthCm ?? 0);
    const widthCm = Number(body.widthCm ?? 0);
    const heightCm = Number(body.heightCm ?? 0);

    if (destinationPostalCode.length !== 5) {
      return res.status(400).json({ error: 'Kode pos tujuan harus 5 digit angka.' });
    }
    if (
      !Number.isFinite(actualWeightGrams) ||
      actualWeightGrams < 0 ||
      actualWeightGrams > 100_000
    ) {
      return res.status(400).json({ error: 'Berat paket tidak valid (0–100.000 gram).' });
    }
    if (
      actualWeightGrams === 0 &&
      !(lengthCm > 0 && widthCm > 0 && heightCm > 0)
    ) {
      return res.status(400).json({ error: 'Isi berat gram atau dimensi paket (P × L × T cm).' });
    }

    const result = await lookupBiteshipRates({
      originPostalCode,
      destinationPostalCode,
      actualWeightGrams,
      lengthCm,
      widthCm,
      heightCm,
      couriers: typeof body.couriers === 'string' ? body.couriers : undefined,
      itemName: typeof body.itemName === 'string' ? body.itemName : undefined,
      itemValue: Number.isFinite(Number(body.itemValue)) ? Number(body.itemValue) : undefined,
    });

    if (result.unconfigured) {
      return res.status(503).json(result);
    }
    return res.status(result.ok ? 200 : 502).json(result);
  });

  app.get('/api/shipping/track/:courier/:waybill', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['order:review', 'dashboard:all']);
    if (!auth) return;
    const result = await trackBiteshipWaybill(
      String(req.params.courier ?? ''),
      String(req.params.waybill ?? ''),
    );
    if (result.unconfigured) {
      return res.status(503).json(result);
    }
    return res.status(result.ok ? 200 : 502).json(result);
  });
}
