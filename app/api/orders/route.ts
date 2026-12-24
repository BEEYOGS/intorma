import { NextResponse } from 'next/server';
import { storeRepo } from '../../../server/store';
import { calculatePromoDiscount, calculateQuote } from '../../../src/lib/pricing';
import { normalizeWA } from '../../../src/lib/format';
import { createOrderRequestSchema } from '../../../server/lib/request-schemas';
import type { QuoteSnapshot } from '../../../src/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsedBody = createOrderRequestSchema.safeParse(raw);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? 'Data pesanan tidak valid.' },
      { status: 400 },
    );
  }
  const body = parsedBody.data;
  const services = await storeRepo.getServices(false);
  const service = services.find((s) => s.id === body.serviceId && s.active);
  if (!service) {
    return NextResponse.json({ error: 'Layanan tidak ditemukan atau sedang nonaktif.' }, { status: 400 });
  }

  const wa = normalizeWA(body.wa);
  if (!wa) {
    return NextResponse.json({ error: 'Nomor WhatsApp tidak valid (contoh: 081234567890).' }, { status: 400 });
  }
  if (service.category === 'design' && !body.designAck) {
    return NextResponse.json(
      { error: 'Centang persetujuan spesifikasi paket desain sebelum mengirim.' },
      { status: 400 },
    );
  }

  let subtotal: number | null = null;
  let total: number | null = null;
  let discountAmount = 0;
  let appliedPromo = '';
  let snapshot: QuoteSnapshot | null = null;
  let qty: number | null = null;
  let widthCm: number | null = null;
  let heightCm: number | null = null;
  let unitRate: number | null = null;

  if (Number(service.price_from) > 0) {
    const quote = calculateQuote(service, {
      qty: body.qty ?? null,
      widthCm: body.widthCm ?? null,
      heightCm: body.heightCm ?? null,
      selected: body.selected ?? null,
    });
    if (quote.error || quote.price == null || !quote.snapshot) {
      return NextResponse.json({ error: quote.error || 'Spesifikasi belum lengkap.' }, { status: 400 });
    }
    subtotal = quote.price;
    total = quote.price;
    qty = quote.qty;
    unitRate = quote.unitRate;
    widthCm = quote.snapshot.width_cm;
    heightCm = quote.snapshot.height_cm;
    snapshot = quote.snapshot;

    const promoInput = body.promoCode.toUpperCase();
    if (promoInput) {
      const promos = await storeRepo.getPromos(true);
      const promo = promos.find((p) => p.code.toUpperCase() === promoInput);
      if (promo) {
        const checked = calculatePromoDiscount(promo, subtotal);
        if (!checked.error) {
          discountAmount = checked.discount;
          total = Math.max(0, subtotal - discountAmount);
          appliedPromo = promo.code;
        }
      }
    }
  }

  const order = await storeRepo.createOrder({
    service,
    name: body.name,
    wa,
    brief: body.brief,
    fileLink: body.fileLink,
    fileName: body.fileName || undefined,
    qty,
    widthCm,
    heightCm,
    unitRate,
    subtotal,
    discountAmount,
    promoCode: appliedPromo,
    total,
    deadlineAt: body.deadlineAt || null,
    snapshot,
  });
  const trackingToken = await storeRepo.getOrderAccessToken(order.code).catch(() => null);
  const trackingUrl = trackingToken ? `/track/${trackingToken}` : undefined;
  return NextResponse.json({ order, trackingToken: trackingToken ?? undefined, trackingUrl }, { status: 201 });
}
