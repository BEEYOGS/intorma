import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['inventory:manage']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const [suppliers, purchaseOrders] = await Promise.all([
    storeRepo.getSuppliers(true),
    storeRepo.getPurchaseOrders(200),
  ]);
  return NextResponse.json({ suppliers, purchaseOrders });
}
