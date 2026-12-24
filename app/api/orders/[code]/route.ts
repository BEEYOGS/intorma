import { NextResponse } from 'next/server';
import { isValidCode, normalizeCode } from '../../../../src/lib/format';
import { isOrderOwnedBy } from '../../../../src/lib/customer';
import { storeRepo } from '../../../../server/store';
import { resolveNextChatCaller } from '../../../_lib/next-chat-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code: rawCode } = await context.params;
  const code = normalizeCode(String(rawCode ?? ''));
  if (!isValidCode(code)) {
    return NextResponse.json(
      { error: 'Format kode pesanan tidak valid (contoh: INT-011226001).' },
      { status: 400 },
    );
  }
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json(
      {
        error: 'Masukkan nomor WhatsApp yang dipakai saat memesan untuk membuka pesanan ini.',
        needsWa: true,
      },
      { status: 401 },
    );
  }
  const order = await storeRepo.getOrderByCode(code);
  if (!order || (caller.role !== 'admin' && !isOrderOwnedBy(order, caller.ref))) {
    return NextResponse.json(
      { error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' },
      { status: 404 },
    );
  }
  return NextResponse.json({ order }, { headers: { 'cache-control': 'no-store' } });
}
