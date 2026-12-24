import { NextResponse } from 'next/server';
import { z } from 'zod';
import { storeRepo } from '../../../server/store';
import { resolveNextChatCaller } from '../../_lib/next-chat-auth';

export const dynamic = 'force-dynamic';

const markReadSchema = z.object({
  id: z.string().trim().min(1),
});

export async function GET(req: Request) {
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json({ error: 'Sesi admin atau pelanggan diperlukan.' }, { status: 401 });
  }
  const url = new URL(req.url);
  const beforeId = url.searchParams.get('before');
  const rawLimit = Number(url.searchParams.get('limit') ?? 20);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 20;
  const page = await storeRepo.listNotifications(caller.role, caller.ref, { beforeId, limit });
  return NextResponse.json(page, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json({ error: 'Sesi admin atau pelanggan diperlukan.' }, { status: 401 });
  }
  const raw = await req.json().catch(() => null);
  const parsed = markReadSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'ID notifikasi tidak valid.' }, { status: 400 });
  }
  const updated = await storeRepo.markNotificationRead(parsed.data.id, caller.role, caller.ref);
  return NextResponse.json({ ok: true, updated });
}
