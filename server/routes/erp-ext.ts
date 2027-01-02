/**
 * Route ERP lanjutan (`rekomendasi-api-in-torma.md` §3):
 * - POST /api/integrations/maps/route               (Google Maps Routes + Haversine lokal)
 * - POST /api/integrations/accurate/preview-invoice (Mapper faktur Accurate Online, read-only)
 * - GET  /api/integrations/sla-estimate             (Blood WASM estimasi hari kerja produksi)
 */
import express from 'express';
import { buildAccurateInvoicePayload, isAccurateConfigured } from '../gateways/accurate';
import { computeFieldRoute } from '../gateways/maps-routes';
import {
  bloodBulkDiscount,
  bloodChargeableWeightGrams,
  bloodChurnScore,
  bloodDpSplit,
  bloodEstimateProductionDays,
  bloodExpressQuote,
  bloodImposeSheets,
  bloodLoyaltySummary,
  bloodMarginMinPrice,
  bloodPrintPreflight,
  bloodRfmTotal,
  bloodRoundPrettyPrice,
  bloodRunwayTenths,
  bloodSeasonalCashback,
  bloodSpandukAreaTotal,
  bloodStickerSheetA3,
  bloodTaxInvoice,
  bloodThrAllowance,
  bloodWebhookBackoffSec,
} from '../lib/blood-wasm';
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

  app.post('/api/integrations/blood/compute', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, [
      'dashboard:all',
      'order:review',
      'hr:manage',
    ]);
    if (!auth) return;
    const body = (req.body ?? {}) as { op?: unknown; args?: Record<string, unknown> };
    const op = String(body.op ?? '').trim();
    const args = body.args && typeof body.args === 'object' ? body.args : {};
    const num = (k: string, d = 0) => {
      const v = Number(args[k] ?? d);
      return Number.isFinite(v) ? v : d;
    };

    switch (op) {
      case 'spanduk_area_total': {
        const r = await bloodSpandukAreaTotal(num('widthCm'), num('heightCm'), num('rate'));
        return res.json({ ok: true, op, result: r.total, engine: r.engine });
      }
      case 'impose_sheets': {
        const r = await bloodImposeSheets(
          num('sheetW'),
          num('sheetH'),
          num('itemW'),
          num('itemH'),
          num('qty'),
        );
        return res.json({ ok: true, op, result: r.sheets, engine: r.engine });
      }
      case 'rfm_total': {
        const r = await bloodRfmTotal(num('days'), num('count'), num('spent'));
        return res.json({ ok: true, op, result: r.total, engine: r.engine });
      }
      case 'thr_allowance': {
        const r = await bloodThrAllowance(num('tenureMonths'), num('fixedWage'));
        return res.json({ ok: true, op, result: r.amount, engine: r.engine });
      }
      case 'churn_score': {
        const r = await bloodChurnScore(
          num('daysSinceLast'),
          num('avgCycleDays', 30),
          num('orderCount'),
          num('complaints'),
        );
        return res.json({ ok: true, op, result: r.score, engine: r.engine });
      }
      case 'runway_tenths': {
        const r = await bloodRunwayTenths(
          num('cashReserve'),
          num('monthlyBurn'),
          num('expectedRevenue'),
        );
        return res.json({ ok: true, op, result: r.tenths, engine: r.engine });
      }
      case 'chargeable_weight_g': {
        const r = await bloodChargeableWeightGrams(
          num('actualGrams'),
          num('lengthCm'),
          num('widthCm'),
          num('heightCm'),
        );
        return res.json({ ok: true, op, result: r.grams, engine: r.engine });
      }
      case 'est_prod_days': {
        const r = await bloodEstimateProductionDays(
          num('queueCount'),
          num('dailyCapacity', 6),
          Boolean(args.express),
        );
        return res.json({ ok: true, op, result: r.days, engine: r.engine });
      }
      case 'webhook_backoff_sec': {
        const r = await bloodWebhookBackoffSec(num('attempt', 1));
        return res.json({ ok: true, op, result: r.seconds, engine: r.engine });
      }
      case 'tax_invoice': {
        const r = await bloodTaxInvoice({
          amount: num('amount'),
          ppnRatePercent: num('ppnRatePercent', 11),
          ppnIncluded: Boolean(args.ppnIncluded),
          applyPph23: Boolean(args.applyPph23),
        });
        return res.json({ ok: true, op, result: r.netPayable, detail: r, engine: r.engine });
      }
      case 'dp_split': {
        const r = await bloodDpSplit(num('totalAmount'), num('dpPercent', 50));
        return res.json({ ok: true, op, result: r.dpAmount, detail: r, engine: r.engine });
      }
      case 'pretty_price': {
        const rawStep = num('step', 1000);
        const step: 500 | 1000 | 5000 = rawStep === 500 ? 500 : rawStep === 5000 ? 5000 : 1000;
        const r = await bloodRoundPrettyPrice(num('value'), step);
        return res.json({ ok: true, op, result: r.price, engine: r.engine });
      }
      case 'express_quote': {
        const rawTier = num('tierCode', 0);
        const tierCode: 0 | 1 | 2 = rawTier === 1 ? 1 : rawTier === 2 ? 2 : 0;
        const r = await bloodExpressQuote(num('basePrice'), tierCode);
        return res.json({ ok: true, op, result: r.finalPrice, detail: r, engine: r.engine });
      }
      case 'bulk_discount': {
        const r = await bloodBulkDiscount(num('unitPrice'), num('qty', 1));
        return res.json({ ok: true, op, result: r.net, detail: r, engine: r.engine });
      }
      case 'preflight_dpi': {
        const usage = args.usage === 'outdoor_banner' ? 'outdoor_banner' : 'indoor_a3';
        const r = await bloodPrintPreflight({
          pixelWidth: num('pixelWidth', 1000),
          pixelHeight: num('pixelHeight', 1000),
          targetWidthCm: num('targetWidthCm', 10),
          targetHeightCm: num('targetHeightCm', 10),
          usage,
        });
        return res.json({ ok: true, op, result: r.effectiveDpi, detail: r, engine: r.engine });
      }
      case 'loyalty_points': {
        const r = await bloodLoyaltySummary(num('totalSpendRupiah'));
        return res.json({ ok: true, op, result: r.pointsEarned, detail: r, engine: r.engine });
      }
      case 'sticker_sheets': {
        const r = await bloodStickerSheetA3(
          num('itemWidthCm', 5),
          num('itemHeightCm', 5),
          num('qty', 100),
          num('gapCm', 0.3),
        );
        return res.json({ ok: true, op, result: r.sheetsNeeded, detail: r, engine: r.engine });
      }
      case 'margin_min_price': {
        const r = await bloodMarginMinPrice(num('hpp'));
        return res.json({ ok: true, op, result: r.recommendedMinPrice, engine: r.engine });
      }
      case 'seasonal_cashback': {
        const r = await bloodSeasonalCashback(
          num('amount'),
          num('minOrder'),
          num('cashbackPercent'),
          num('maxCashback'),
        );
        return res.json({ ok: true, op, result: r.cashback, engine: r.engine });
      }
      default:
        return res.status(400).json({ error: 'Operasi Blood WASM tidak dikenali.' });
    }
  });
}
