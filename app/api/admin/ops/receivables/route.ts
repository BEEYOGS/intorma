import { NextResponse } from 'next/server';
import { z } from 'zod';
import { opsRepo } from '../../../../../server/lib/ops-store';
import { normalizeCode } from '../../../../../src/lib/format';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const activitySchema = z.object({
  orderCode: z.string().trim().min(4).max(40),
  channel: z.enum(['wa', 'call', 'email', 'visit', 'internal']),
  outcome: z.string().trim().min(2).max(120),
  note: z.string().trim().max(400).optional().default(''),
  status: z.enum(['not_due', 'due_soon', 'overdue', 'promise_to_pay', 'disputed', 'collection_hold', 'settled', 'written_off']).optional(),
  promiseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  disputeReason: z.string().trim().max(300).optional(),
});

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['billing:collect', 'payment:confirm']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await opsRepo.getReceivables(), { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['billing:collect', 'payment:confirm']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = activitySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Aktivitas penagihan tidak valid.' }, { status: 400 });
  }
  const result = await opsRepo.logCollectionActivity({
    ...parsed.data,
    orderCode: normalizeCode(parsed.data.orderCode),
    actor: auth.actor,
  });
  return NextResponse.json(result, { status: 201 });
}
