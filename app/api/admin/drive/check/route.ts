import { NextResponse } from 'next/server';
import { probeDriveConnection } from '../../../../../server/gateways/drive';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const result = await probeDriveConnection();
  return NextResponse.json(result, {
    status: result.ok ? 200 : 200,
    headers: { 'cache-control': 'no-store' },
  });
}
