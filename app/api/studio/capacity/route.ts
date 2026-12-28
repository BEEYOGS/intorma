import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { configRepo } from '../../../../server/lib/config-store';
import { getEnv } from '../../../../server/env';
import { studioCapacity } from '../../../../src/lib/capacity';

export const dynamic = 'force-dynamic';

export async function GET() {
  const env = getEnv();
  const [orders, capacityCfg] = await Promise.all([
    storeRepo.getOrders().catch(() => []),
    configRepo.resolveValue('production.daily_capacity').catch(() => null),
  ]);
  const cfgDaily = Number(capacityCfg?.value);
  const dailyCapacity =
    capacityCfg && capacityCfg.source !== 'system_default' && Number.isFinite(cfgDaily) && cfgDaily >= 1
      ? Math.round(cfgDaily)
      : env.studioDailyCapacity;
  return NextResponse.json({ ...studioCapacity(orders, { now: new Date(), dailyCapacity }), dailyCapacity });
}
