import { NextResponse } from 'next/server';
import { z } from 'zod';
import { opsExtRepo } from '../../../../server/lib/ops-ext-store';
import { normalizeCode } from '../../../../src/lib/format';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const actionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('cash_account'),
    code: z.string().trim().min(2).max(24),
    name: z.string().trim().min(2).max(100),
    accountType: z.enum(['cash', 'petty_cash', 'bank', 'gateway']),
    openingBalance: z.number().int().min(0),
  }),
  z.object({
    kind: z.literal('cash_close'),
    accountId: z.string().trim().min(2),
    closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    countedBalance: z.number().int().min(0),
    varianceNote: z.string().trim().max(400).optional().default(''),
  }),
  z.object({
    kind: z.literal('asset'),
    assetCode: z.string().trim().min(2).max(32),
    name: z.string().trim().min(2).max(120),
    machineType: z.string().trim().max(60).default('printer'),
    brandModel: z.string().trim().max(120).optional().default(''),
    location: z.string().trim().max(80).optional().default('Utama'),
    hourlyRate: z.number().int().min(0).default(0),
  }),
  z.object({
    kind: z.literal('reservation'),
    orderCode: z.string().trim().min(4).max(40),
    inventoryItemId: z.string().trim().min(1).max(80),
    qty: z.number().positive(),
    note: z.string().trim().max(300).optional().default(''),
  }),
  z.object({
    kind: z.literal('training'),
    code: z.string().trim().min(2).max(32),
    title: z.string().trim().min(3).max(120),
    department: z.string().trim().max(60).default('Produksi'),
    duration_hours: z.number().int().min(1).default(4),
    target_level: z.enum(['L1', 'L2', 'L3', 'L4']).default('L2'),
    mentor: z.string().trim().max(100).optional().default(''),
  }),
]);

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage', 'dashboard:all', 'inventory:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await opsExtRepo.getSnapshot(), { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = actionSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Payload tidak valid.' }, { status: 400 });
  const body = parsed.data;

  if (body.kind === 'cash_account' || body.kind === 'cash_close') {
    const auth = await authorizeNextAdmin(req, ['settings:manage', 'payment:confirm']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (body.kind === 'cash_account') return NextResponse.json({ account: await opsExtRepo.createCashAccount(body, auth.actor) }, { status: 201 });
    const r = await opsExtRepo.closeDailyCash({ ...body, actor: auth.actor });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { status: 201 });
  }
  if (body.kind === 'asset') {
    const auth = await authorizeNextAdmin(req, ['settings:manage', 'production:update']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    return NextResponse.json({ asset: await opsExtRepo.createAsset(body, auth.actor) }, { status: 201 });
  }
  if (body.kind === 'reservation') {
    const auth = await authorizeNextAdmin(req, ['inventory:manage']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const r = await opsExtRepo.reserveStock({ ...body, orderCode: normalizeCode(body.orderCode), actor: auth.actor });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { status: 201 });
  }
  const auth = await authorizeNextAdmin(req, ['hr:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json({ program: await opsExtRepo.createTrainingProgram(body, auth.actor) }, { status: 201 });
}
