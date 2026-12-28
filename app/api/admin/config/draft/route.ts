import { NextResponse } from 'next/server';
import { z } from 'zod';
import { configRepo } from '../../../../../server/lib/config-store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const draftSchema = z.object({
  key: z.string().trim().min(2).max(120),
  value: z.unknown(),
  companyId: z.string().trim().max(80).optional(),
  locationId: z.string().trim().max(80).optional(),
  scopeType: z.enum(['global', 'company', 'location', 'department', 'grade']).optional(),
  scopeId: z.string().trim().max(80).optional(),
  effectiveFrom: z.string().trim().max(80).optional(),
  effectiveUntil: z.string().trim().max(80).nullable().optional(),
  reason: z.string().trim().max(500).optional(),
  sourceDocument: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['config:draft']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Draft konfigurasi tidak valid.' },
      { status: 400 },
    );
  }
  const result = await configRepo.createDraft({
    ...parsed.data,
    actor: auth.actor,
    roles: auth.roles,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result, { status: 201 });
}
