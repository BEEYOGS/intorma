import { NextResponse } from 'next/server';
import { configRepo } from '../../../../../../server/lib/config-store';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ versionId: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['config:publish']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { versionId } = await context.params;
  const result = await configRepo.publishVersion({
    versionId,
    actor: auth.actor,
    roles: auth.roles,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
