import { NextResponse } from 'next/server';
import { testIntegrationProvider } from '../../../../../../server/lib/integrations-registry';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['settings:manage', 'dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { provider } = await context.params;
  const result = await testIntegrationProvider(provider);
  if (!result) {
    return NextResponse.json({ error: 'Provider integrasi tidak dikenali.' }, { status: 404 });
  }
  return NextResponse.json(result, { headers: { 'cache-control': 'no-store' } });
}
