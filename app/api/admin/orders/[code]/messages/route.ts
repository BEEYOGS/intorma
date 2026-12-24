import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidCode, normalizeCode } from '../../../../../../src/lib/format';
import { messageBodyError, normalizeMessageBody } from '../../../../../../src/lib/messages';
import { isOrderOwnedBy } from '../../../../../../src/lib/customer';
import { storeRepo } from '../../../../../../server/store';
import { resolveNextChatCaller } from '../../../../../_lib/next-chat-auth';

export const dynamic = 'force-dynamic';

const postSchema = z.object({
  body: z.string().min(1).max(4000),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code: rawCode } = await context.params;
  const code = normalizeCode(String(rawCode ?? ''));
  if (!isValidCode(code)) {
    return NextResponse.json({ error: 'Kode pesanan tidak valid.' }, { status: 400 });
  }
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json({ error: 'Autentikasi diperlukan.' }, { status: 401 });
  }
  const order = await storeRepo.getOrderByCode(code);
  if (!order || (caller.role !== 'admin' && !isOrderOwnedBy(order, caller.ref))) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const messages = await storeRepo.getOrderMessages(code);
  return NextResponse.json({ messages }, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code: rawCode } = await context.params;
  const code = normalizeCode(String(rawCode ?? ''));
  if (!isValidCode(code)) {
    return NextResponse.json({ error: 'Kode pesanan tidak valid.' }, { status: 400 });
  }
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json({ error: 'Autentikasi diperlukan.' }, { status: 401 });
  }
  const order = await storeRepo.getOrderByCode(code);
  if (!order || (caller.role !== 'admin' && !isOrderOwnedBy(order, caller.ref))) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const raw = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Pesan tidak valid.' }, { status: 400 });
  }
  const body = normalizeMessageBody(parsed.data.body);
  const err = messageBodyError(body);
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  const message = await storeRepo.createOrderMessage({
    orderCode: code,
    sender: caller.role === 'admin' ? 'studio' : 'customer',
    body,
  });
  return NextResponse.json({ message }, { status: 201 });
}
