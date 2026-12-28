import { NextResponse } from 'next/server';
import { z } from 'zod';
import { configRepo } from '../../../../../server/lib/config-store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const wageRuleSchema = z.object({
  id: z.string().trim().max(120).optional().default(''),
  country_code: z.string().trim().max(8).optional().default('ID'),
  province_code: z.string().trim().min(1).max(20),
  province_name: z.string().trim().min(2).max(100),
  regency_code: z.string().trim().min(1).max(20),
  regency_name: z.string().trim().min(2).max(120),
  minimum_type: z.enum(['UMP', 'UMK', 'UMSP', 'UMSK']),
  sector_code: z.string().trim().max(40).optional().default(''),
  amount: z.number().int().min(0).max(100_000_000),
  valid_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  valid_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  decree_number: z.string().trim().max(160).optional().default(''),
  source_document_url: z.string().trim().max(500).optional().default(''),
  verification_status: z.enum(['draft', 'verified', 'superseded']).default('draft'),
});

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['wage_rules:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const rules = await configRepo.listWageRules();
  return NextResponse.json({ rules }, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['wage_rules:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = wageRuleSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Aturan UMK/UMP tidak valid.' },
      { status: 400 },
    );
  }
  const result = await configRepo.upsertWageRule(parsed.data, auth.actor);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result, { status: 201 });
}
