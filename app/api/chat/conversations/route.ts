import { NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizeWA } from '../../../../src/lib/format';
import { storeRepo } from '../../../../server/store';
import { resolveNextChatCaller } from '../../../_lib/next-chat-auth';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  customerWa: z.string().optional(),
  subject: z.string().max(120).optional(),
});

export async function GET(req: Request) {
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json(
      { error: 'Aktifkan sesi pelanggan atau admin terlebih dahulu.' },
      { status: 401 },
    );
  }
  try {
    const conversations = await storeRepo.listChatConversations({
      role: caller.role,
      ref: caller.ref,
    });
    return NextResponse.json(
      { conversations },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memuat percakapan.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json(
      { error: 'Aktifkan sesi pelanggan atau admin terlebih dahulu.' },
      { status: 401 },
    );
  }
  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input percakapan tidak valid.' }, { status: 400 });
  }
  const requestedWa =
    caller.role === 'admin' ? normalizeWA(String(parsed.data.customerWa ?? '')) : caller.ref;
  if (!requestedWa) {
    return NextResponse.json({ error: 'Nomor WhatsApp pelanggan tidak valid.' }, { status: 400 });
  }
  if (caller.role === 'customer' && requestedWa !== caller.ref) {
    return NextResponse.json(
      { error: 'Tidak dapat membuka percakapan pelanggan lain.' },
      { status: 403 },
    );
  }
  const profile = await storeRepo.getCustomerProfile(requestedWa).catch(() => null);
  if (!profile) {
    return NextResponse.json(
      { error: 'Pelanggan dengan nomor ini belum memiliki pesanan.' },
      { status: 404 },
    );
  }
  const conversation = await storeRepo.getOrCreateChatConversation({
    customerWa: requestedWa,
    customerName: profile.name || 'Pelanggan',
    subject: String(parsed.data.subject ?? '').slice(0, 120),
  });
  return NextResponse.json({ conversation }, { status: 201 });
}
