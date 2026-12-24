import { NextResponse } from 'next/server';
import { storeRepo } from '../../../server/store';
import { resolveNextChatCaller } from '../../_lib/next-chat-auth';
import type { InboxThread } from '../../../src/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json(
      { error: 'Akses ditolak: tanpa identitas customer atau admin.' },
      { status: 403 },
    );
  }
  const viewer = caller.role === 'admin' ? 'studio' : 'customer';
  const threads = await storeRepo
    .listInboxThreads(viewer, { wa: caller.role === 'admin' ? undefined : caller.ref })
    .catch((): InboxThread[] => []);
  const totalUnread = threads.reduce((sum, thread) => sum + thread.unread, 0);
  return NextResponse.json(
    { viewer, threads, totalUnread },
    { headers: { 'cache-control': 'no-store' } },
  );
}
