import { NextResponse } from 'next/server';
import { normalizeWA } from '../../../../src/lib/format';
import { storeRepo } from '../../../../server/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const wa = normalizeWA(String(req.headers.get('x-customer-wa') ?? ''));
  if (!wa) {
    return NextResponse.json(
      { error: 'Masukkan nomor WhatsApp yang valid.' },
      { status: 401 },
    );
  }
  const orders = await storeRepo.getOrdersByWa(wa);
  return NextResponse.json({ orders, wa }, { headers: { 'cache-control': 'no-store' } });
}
