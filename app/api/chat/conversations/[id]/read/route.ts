import { NextResponse } from 'next/server';
import { isConversationId } from '../../../../../../server/lib/chat-auth';
import { storeRepo } from '../../../../../../server/store';
import { resolveNextChatCaller } from '../../../../../_lib/next-chat-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const caller = await resolveNextChatCaller(req);
  if (!caller) {
    return NextResponse.json(
      { error: 'Aktifkan sesi pelanggan atau admin terlebih dahulu.' },
      { status: 401 },
    );
  }
  const { id } = await context.params;
  if (!isConversationId(id)) {
    return NextResponse.json({ error: 'Percakapan tidak ditemukan.' }, { status: 404 });
  }
  const conversation = await storeRepo.getChatConversation(id);
  if (!conversation || (caller.role === 'customer' && conversation.customer_wa !== caller.ref)) {
    return NextResponse.json({ error: 'Percakapan tidak ditemukan.' }, { status: 404 });
  }
  const marked = await storeRepo.markChatConversationRead(conversation.id, {
    role: caller.role,
    ref: caller.ref,
  });
  await storeRepo
    .markChatNotificationsRead(conversation.id, caller.role, caller.ref)
    .catch(() => 0);
  return NextResponse.json({ ok: true, marked });
}
