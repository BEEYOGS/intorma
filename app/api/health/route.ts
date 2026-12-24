import { NextResponse } from 'next/server';
import { storeRepo } from '../../../server/store';
import { getEnv } from '../../../server/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  const env = getEnv();
  const db = await storeRepo.checkHealth().catch(() => ({ ok: false, mode: 'unknown' }));
  return NextResponse.json({
    ok: true,
    runtime: 'nextjs-app-router',
    db,
    gateways: {
      midtrans: env.midtrans.enabled,
      wa: env.waConfigured,
      drive: env.driveEnabled,
    },
    ts: new Date().toISOString(),
  });
}
