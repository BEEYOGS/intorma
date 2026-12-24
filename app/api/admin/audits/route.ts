import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const url = new URL(req.url);
  const rawLimit = Number(url.searchParams.get('limit') ?? 100);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(250, Math.floor(rawLimit))) : 100;
  const audits = await storeRepo.getAudits(limit);
  return NextResponse.json({ audits }, { headers: { 'cache-control': 'no-store' } });
}
