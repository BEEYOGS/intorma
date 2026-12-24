import { NextResponse } from 'next/server';
import { z } from 'zod';
import { messageBodyError, normalizeMessageBody } from '../../../../../../src/lib/messages';
import { uploadFileAccessToken } from '../../../../../../server/gateways/drive';
import { isConversationId, type ChatCaller } from '../../../../../../server/lib/chat-auth';
import { storeRepo, type ChatMessageRecord } from '../../../../../../server/store';
import { resolveNextChatCaller } from '../../../../../_lib/next-chat-auth';

export const dynamic = 'force-dynamic';

const postSchema = z.object({
  body: z.string().max(4000).optional(),
  clientMessageId: z.string().regex(/^[A-Za-z0-9_-]{8,80}$/).optional(),
});

function withAttachmentUrl<T extends ChatMessageRecord>(message: T): T {
  if (!message.attachment) return message;
  return {
    ...message,
    attachment: {
      ...message.attachment,
      url: `/api/upload/${message.attachment.code}?t=${uploadFileAccessToken(message.attachment.code)}`,
    },
  };
}

async function displayNameFor(caller: ChatCaller): Promise<string> {
  if (caller.role === 'admin') return caller.actor ? `Studio · ${caller.actor}` : 'Studio in.torma';
  const profile = await storeRepo.getCustomerProfile(caller.ref).catch(() => null);
  return profile?.name || 'Pelanggan';
}

export async function GET(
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
  const url = new URL(req.url);
  const rawLimit = Number(url.searchParams.get('limit') ?? 30);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(60, Math.floor(rawLimit))) : 30;
  const beforeId = url.searchParams.get('before');
  const page = await storeRepo.listChatMessages(
    conversation.id,
    { role: caller.role, ref: caller.ref },
    { beforeId, limit },
  );
  if (!page) {
    return NextResponse.json({ error: 'Percakapan tidak ditemukan.' }, { status: 404 });
  }
  return NextResponse.json(
    {
      ...page,
      messages: page.messages.map(withAttachmentUrl),
      viewer: { role: caller.role, name: await displayNameFor(caller) },
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}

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
  if (conversation.status === 'closed') {
    return NextResponse.json(
      { error: 'Percakapan ini sudah ditutup. Hubungi studio lewat WhatsApp.' },
      { status: 400 },
    );
  }
  const raw = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: 'Format pesan tidak valid.' }, { status: 400 });
  }
  const body = normalizeMessageBody(parsed.data.body ?? '');
  const bodyError = messageBodyError(body);
  if (bodyError) {
    return NextResponse.json({ error: bodyError }, { status: 400 });
  }
  const senderName = await displayNameFor(caller);
  const result = await storeRepo.createChatMessage({
    conversationId: conversation.id,
    sender: caller.role === 'admin' ? 'studio' : 'customer',
    senderName,
    body,
    clientMessageId: parsed.data.clientMessageId ?? null,
    attachment: null,
  });
  return NextResponse.json(
    { message: withAttachmentUrl(result.message), created: result.created },
    { status: 201 },
  );
}
