import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { auditMutasi } from '../../../../src/lib/stok-audit';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['inventory:manage', 'production:view_queue']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const [items, movements] = await Promise.all([
    storeRepo.getInventoryItems(),
    storeRepo.getInventoryMovements(100),
  ]);
  return NextResponse.json({ items, movements, audit: auditMutasi(movements) });
}
