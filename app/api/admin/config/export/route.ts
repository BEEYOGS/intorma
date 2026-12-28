import { NextResponse } from 'next/server';
import { configRepo } from '../../../../../server/lib/config-store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['config:view']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const payload = await configRepo.exportNonSecretConfig();
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': 'attachment; filename="intorma-config-non-secret.json"',
      'cache-control': 'no-store',
    },
  });
}
