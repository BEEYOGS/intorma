import { NextResponse } from 'next/server';
import { z } from 'zod';
import { configRepo } from '../../../../../../server/lib/config-store';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const rollbackSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan rollback minimal 5 karakter.').max(500),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ versionId: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['config:rollback']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = rollbackSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Alasan rollback tidak valid.' },
      { status: 400 },
    );
  }
  const { versionId } = await context.params;
  const result = await configRepo.rollbackToVersion({
    versionId,
    actor: auth.actor,
    roles: auth.roles,
    reason: parsed.data.reason,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
