import { NextResponse } from 'next/server';
import { getEnv } from '../../../../server/env';
import { buildIntegrationProviders } from '../../../../server/lib/integrations-registry';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const env = getEnv();
  const started = Date.now();
  let dbOk = true;
  try {
    await storeRepo.getSettings();
  } catch {
    dbOk = false;
  }
  const latencyMs = Date.now() - started;
  const providers = await buildIntegrationProviders();

  return NextResponse.json(
    {
      siteUrl: env.siteUrl,
      database: {
        driver: process.env.DATABASE_URL ? 'postgres' : 'local',
        ok: dbOk,
        latencyMs,
      },
      whatsapp: {
        configured: env.waConfigured,
        provider: env.waProvider,
      },
      midtrans: {
        enabled: env.midtrans.enabled,
        production: env.midtrans.environment === 'production',
        mismatch: env.midtrans.mismatch,
      },
      drive: {
        enabled: Boolean(env.driveEnabled),
      },
      security: {
        cronConfigured: Boolean(env.cronSecret),
        vapidConfigured: env.vapidConfigured,
        adminPasswordEnabled: Boolean(env.adminPassword),
      },
      providers,
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
