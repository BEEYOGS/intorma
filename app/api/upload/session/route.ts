import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import type express from 'express';
import { getEnv } from '../../../../server/env';
import { createUploadToken } from '../../../../server/gateways/drive';
import { verifyAdminHeader } from '../../../../server/lib/middleware';
import { resolveCustomerCaller } from '../../../../server/lib/customer-session';
import { normalizeWA } from '../../../../src/lib/format';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const fakeReq = {
    headers: {
      authorization: req.headers.get('authorization') ?? undefined,
      'x-customer-wa': req.headers.get('x-customer-wa') ?? undefined,
      'x-customer-session': req.headers.get('x-customer-session') ?? undefined,
      cookie: req.headers.get('cookie') ?? undefined,
    },
  } as unknown as express.Request;

  const isAdmin = verifyAdminHeader(fakeReq).ok;
  const wa = normalizeWA(resolveCustomerCaller(fakeReq).wa);
  if (!isAdmin && !wa) {
    return NextResponse.json(
      { error: 'Nomor WhatsApp wajib diisi sebelum mengunggah berkas.' },
      { status: 403 },
    );
  }
  const env = getEnv();
  if (!env.driveEnabled) {
    return NextResponse.json(
      { error: 'Google Drive belum aktif di server.', drive: false },
      { status: 503 },
    );
  }
  const sessionId = crypto.randomBytes(8).toString('hex');
  const token = createUploadToken(sessionId, isAdmin ? 'admin' : 'customer', wa ?? '');
  return NextResponse.json(
    { token, drive: true },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
