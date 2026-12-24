import { NextResponse } from 'next/server';
import type express from 'express';
import { verifyAdminHeader } from '../../../../server/lib/middleware';
import { revokeAdminSession } from '../../../../server/lib/admin-sessions';
import { storeRepo } from '../../../../server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const fakeReq = {
    headers: { authorization: req.headers.get('authorization') ?? undefined },
  } as unknown as express.Request;
  const auth = verifyAdminHeader(fakeReq);
  if (!auth.ok || !auth.jti) {
    return NextResponse.json({ ok: true, revoked: false });
  }
  const revoked = await revokeAdminSession(auth.jti);
  await storeRepo.addAudit(auth.actor, 'ADMIN_LOGOUT', 'auth', 'Keluar dari konsol admin (Next.js)').catch(() => undefined);
  return NextResponse.json({ ok: true, revoked });
}
