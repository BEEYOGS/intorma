import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { studioCapacity } from '../../../../src/lib/capacity';

export const dynamic = 'force-dynamic';

export async function GET() {
  const orders = await storeRepo.getOrders().catch(() => []);
  return NextResponse.json(studioCapacity(orders));
}
