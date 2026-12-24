import { NextResponse } from 'next/server';
import { storeRepo } from '../../../server/store';
import { getEnv } from '../../../server/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  const env = getEnv();
  const [services, promos, reviews, settings] = await Promise.all([
    storeRepo.getServices(false),
    storeRepo.getPromos(true),
    storeRepo.getReviews(true),
    storeRepo.getSettings(),
  ]);
  return NextResponse.json({
    services,
    promos,
    reviews,
    settings,
    gateways: {
      midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch,
      waConfigured: env.waConfigured,
      driveEnabled: env.driveEnabled,
    },
  });
}
