import { NextResponse } from 'next/server';
import { z } from 'zod';
import { v4MetaRepo } from '../../../../server/lib/v4-meta-store';
import { normalizeCode } from '../../../../src/lib/format';
import type { BusinessRule } from '../../../../src/lib/rule-engine';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const postSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('order_item'),
    order_code: z.string().trim().min(4).max(40),
    product_name: z.string().trim().min(2).max(120),
    category: z.string().trim().max(40).default('print'),
    width_mm: z.number().int().positive().nullable().optional().default(null),
    height_mm: z.number().int().positive().nullable().optional().default(null),
    qty: z.number().int().min(1).default(1),
    material: z.string().trim().max(100).optional().default(''),
    finishing: z.string().trim().max(100).optional().default(''),
    unit_price: z.number().int().min(0).default(0),
    snapshot_json: z.record(z.string(), z.unknown()).optional().default({}),
  }),
  z.object({
    kind: z.literal('work_order'),
    orderCode: z.string().trim().min(4).max(40),
    orderItemId: z.string().trim().max(80).nullable().optional(),
    machineCode: z.string().trim().min(1).max(60),
    assignedOperator: z.string().trim().max(80).optional(),
    routeSteps: z.array(z.string().trim().min(2).max(40)).optional(),
    proofVersionRef: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({
    kind: z.literal('custom_field'),
    entity: z.enum(['order', 'customer', 'product', 'employee']),
    field_key: z.string().trim().min(2).max(50),
    label: z.string().trim().min(2).max(100),
    field_type: z.enum(['text', 'long_text', 'number', 'decimal', 'currency', 'date', 'boolean', 'select', 'multi_select']),
    required: z.boolean().optional().default(false),
    options_json: z.array(z.string().trim().max(80)).optional().default([]),
  }),
  z.object({
    kind: z.literal('rule'),
    rule: z.record(z.string(), z.unknown()),
  }),
]);

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['config:view']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await v4MetaRepo.getSnapshot(), { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Payload tidak valid.' }, { status: 400 });
  }
  const body = parsed.data;

  if (body.kind === 'order_item') {
    const auth = await authorizeNextAdmin(req, ['order:review']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { kind: _kind, ...rest } = body;
    return NextResponse.json(
      { item: await v4MetaRepo.createOrderItem({ ...rest, order_code: normalizeCode(rest.order_code) }, auth.actor) },
      { status: 201 },
    );
  }
  if (body.kind === 'work_order') {
    const auth = await authorizeNextAdmin(req, ['production:update']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { kind: _kind, ...rest } = body;
    return NextResponse.json(
      { workOrder: await v4MetaRepo.createWorkOrder({ ...rest, orderCode: normalizeCode(rest.orderCode), actor: auth.actor }) },
      { status: 201 },
    );
  }
  if (body.kind === 'custom_field') {
    const auth = await authorizeNextAdmin(req, ['config:draft']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { kind: _kind, ...rest } = body;
    const r = await v4MetaRepo.createCustomField(rest, auth.actor);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { status: 201 });
  }
  const auth = await authorizeNextAdmin(req, ['config:publish']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const r = await v4MetaRepo.createRule(body.rule as unknown as BusinessRule, auth.actor);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r, { status: 201 });
}
