import { NextResponse } from 'next/server';
import { storeRepo } from '../../../server/store';
import { calculatePromoDiscount, calculateQuote } from '../../../src/lib/pricing';
import type { QuoteSelection } from '../../../src/lib/types';

export const dynamic = 'force-dynamic';

function scalarInput(value: unknown): string | number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') return value;
  return null;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Body harus berupa JSON object.' }, { status: 400 });
  }
  const serviceId = String(body.serviceId ?? '').trim();
  if (!serviceId) {
    return NextResponse.json({ error: 'serviceId wajib diisi.' }, { status: 400 });
  }

  const services = await storeRepo.getServices(false);
  const service = services.find((candidate) => candidate.id === serviceId);
  if (!service) {
    return NextResponse.json({ error: 'Layanan tidak ditemukan atau sedang nonaktif.' }, { status: 404 });
  }
  if (!(Number(service.price_from) > 0)) {
    return NextResponse.json(
      { error: 'Harga layanan ini ditetapkan setelah brief masuk.', priceOnRequest: true },
      { status: 422 },
    );
  }

  const selected =
    body.selected && typeof body.selected === 'object' && !Array.isArray(body.selected)
      ? (body.selected as QuoteSelection)
      : null;
  const quote = calculateQuote(service, {
    qty: scalarInput(body.qty),
    widthCm: scalarInput(body.widthCm),
    heightCm: scalarInput(body.heightCm),
    selected,
  });
  if (quote.error || quote.price == null || !quote.snapshot) {
    return NextResponse.json({ error: quote.error || 'Spesifikasi belum lengkap.' }, { status: 400 });
  }

  let discount = 0;
  let promoCode: string | null = null;
  let promoError: string | null = null;
  const promoInput = String(body.promoCode ?? '').trim().toUpperCase();
  if (promoInput) {
    const promos = await storeRepo.getPromos(true);
    const promo = promos.find((candidate) => candidate.code.toUpperCase() === promoInput);
    if (!promo) {
      promoError = 'Kode promo tidak ditemukan atau sudah berakhir.';
    } else {
      const checked = calculatePromoDiscount(promo, quote.price);
      if (checked.error) promoError = checked.error;
      else {
        discount = checked.discount;
        promoCode = promo.code;
      }
    }
  }

  return NextResponse.json({
    serviceId: service.id,
    serviceName: service.name,
    price: quote.price,
    subtotal: quote.subtotal ?? quote.price,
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
  });
}
