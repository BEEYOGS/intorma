import type express from 'express';
import { normalizeWA } from '../../src/lib/format';
import { refreshRevokedFromDatabase } from '../../server/lib/admin-sessions';
import { verifyAdminHeader } from '../../server/lib/middleware';
import type { ChatCaller } from '../../server/lib/chat-auth';

export async function resolveNextChatCaller(req: Request): Promise<ChatCaller | null> {
  await refreshRevokedFromDatabase();
  const fakeReq = {
    headers: { authorization: req.headers.get('authorization') ?? undefined },
    get: (name: string) => req.headers.get(name),
  } as unknown as express.Request;
  const admin = verifyAdminHeader(fakeReq);
  if (admin.ok) {
    return { role: 'admin', ref: 'studio', actor: admin.actor, isAdmin: true };
  }
  const wa = normalizeWA(String(req.headers.get('x-customer-wa') ?? ''));
  if (!wa) return null;
  return { role: 'customer', ref: wa, actor: wa, isAdmin: false };
}
