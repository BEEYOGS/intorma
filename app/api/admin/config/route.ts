import { NextResponse } from 'next/server';
import { configRepo } from '../../../../server/lib/config-store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['config:view']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const url = new URL(req.url);
  const companyId = url.searchParams.get('companyId') || undefined;
  const locationId = url.searchParams.get('locationId') || undefined;
  const snapshot = await configRepo.getSnapshot(auth.roles, { companyId, locationId });
  return NextResponse.json(snapshot, { headers: { 'cache-control': 'no-store' } });
}
