import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { resolveNextChatCaller } from '../../../_lib/next-chat-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json({ error: 'Autentikasi diperlukan.' }, { status: 401 });
  }
  const unread = await storeRepo.getUnreadTotals(caller.role, caller.ref);
  return NextResponse.json(
    { total: unread.total, chat: unread.chat, order: unread.order },
    { headers: { 'cache-control': 'no-store' } },
  );
}
