import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { calculatePromoDiscount } from '../../../../src/lib/pricing';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const code = String(body?.code ?? '').trim().toUpperCase();
  const amount = Number(body?.amount ?? 0);
  if (!code) {
    return NextResponse.json({ valid: false, error: 'Masukkan kode promo.' }, { status: 400 });
  }
  const promos = await storeRepo.getPromos(true);
  const promo = promos.find((p) => p.code.toUpperCase() === code);
  if (!promo) {
    return NextResponse.json({ valid: false, error: 'Kode promo tidak ditemukan.' }, { status: 404 });
  }
  const checked = calculatePromoDiscount(promo, Number.isFinite(amount) ? amount : 0);
  if (checked.error) {
    return NextResponse.json({ valid: false, error: checked.error }, { status: 400 });
  }
  return NextResponse.json({
    valid: true,
    code: promo.code,
    discount: checked.discount,
    description: promo.description,
  });
}
