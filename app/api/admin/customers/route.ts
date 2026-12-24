import { NextResponse } from 'next/server';
import { buildCustomerSummaries } from '../../../../src/lib/analytics';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const orders = await storeRepo.getOrders();
  const customers = buildCustomerSummaries(orders);
  return NextResponse.json({ customers }, { headers: { 'cache-control': 'no-store' } });
}
