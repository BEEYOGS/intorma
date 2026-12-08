/**
 * Quote route handler — kalkulasi harga di server.
 *
 * Pelanggan, kalkulator, simulator admin, dan pembuatan pesanan memakai
 * `calculateQuote` yang sama; endpoint ini membuat hasilnya dapat diverifikasi
 * lewat HTTP tanpa mempercayai angka dari browser.
 *
 * - POST /api/quote — hitung harga untuk service + qty/ukuran/opsi + promo.
 */
import express from 'express';
import { storeRepo } from '../store';
import { calculatePromoDiscount, calculateQuote } from '../../src/lib/pricing';
import { verifyAdminHeader } from '../lib/middleware';
import { badRequest, notFound } from '../lib/responses';
import { writeLimiter } from '../lib/rate-limit';
import { isPlainObject, trim, trimUpper } from '../lib/validate';
import type { QuoteResponse } from '../../src/lib/types';

/** Terima hanya skalar dari body; object/array diabaikan alih-alih dikonversi diam-diam. */
function scalarInput(value: unknown): string | number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') return value;
  return null;
}

export function mountQuoteRoutes(app: express.Express): void {
  app.post('/api/quote', writeLimiter(), async (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const serviceId = trim(body.serviceId);
    if (!serviceId) return badRequest(res, 'serviceId wajib diisi.');

    // Layanan nonaktif hanya boleh disimulasikan admin yang memverifikasi tokennya.
    const includeInactive = verifyAdminHeader(req).ok && body.includeInactive === true;
    const services = await storeRepo.getServices(includeInactive);
    const service = services.find((candidate) => candidate.id === serviceId);
    if (!service) return notFound(res, 'Layanan tidak ditemukan atau sedang nonaktif.');

    if (!(Number(service.price_from) > 0)) {
      return res.status(422).json({
        error: 'Harga layanan ini ditetapkan setelah brief masuk. Hubungi studio untuk penawaran.',
        priceOnRequest: true,
      });
    }

    const quote = calculateQuote(service, {
      qty: scalarInput(body.qty),
      widthCm: scalarInput(body.widthCm),
      heightCm: scalarInput(body.heightCm),
      selected: isPlainObject(body.selected)
        ? (body.selected as Record<string, string[] | string>)
        : null,
    });
    if (quote.error || quote.price == null || !quote.snapshot) {
      return badRequest(res, quote.error || 'Spesifikasi belum lengkap.');
    }

    let discount = 0;
    let promoCode: string | null = null;
    let promoError: string | null = null;
    const promoInput = trimUpper(body.promoCode);
    if (promoInput) {
      const promo = await storeRepo.findPromoByCode(promoInput);
      const result = calculatePromoDiscount(promo, quote.price);
      if (result.error || !promo) {
        promoError = result.error || 'Kode promo tidak ditemukan.';
      } else {
        discount = result.discount;
        promoCode = promo.code;
      }
    }

    const payload: QuoteResponse = {
      serviceId: service.id,
      serviceName: service.name,
      price: quote.price,
      subtotal: quote.price,
      discount,
      total: Math.max(0, quote.price - discount),
      promoCode,
      promoError,
      qty: quote.qty,
      area: quote.area,
      unit: quote.unit,
      unitRate: quote.unitRate,
      lines: quote.lines,
      options: quote.options,
      snapshot: quote.snapshot,
    };

    res.set('Cache-Control', 'no-store');
    res.json({ quote: payload });
  });
}
