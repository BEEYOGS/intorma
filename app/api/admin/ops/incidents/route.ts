import { NextResponse } from 'next/server';
import { z } from 'zod';
import { opsRepo } from '../../../../../server/lib/ops-store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const issueSchema = z.object({
  category: z.string().trim().min(2).max(60).default('bug'),
  module: z.string().trim().min(2).max(60).default('general'),
  description: z.string().trim().min(5).max(1000),
  severity: z.enum(['P0', 'P1', 'P2', 'P3']).optional(),
});

const updateSchema = z.object({
  id: z.string().trim().min(2).max(80),
  status: z.enum(['detected', 'acknowledged', 'assigned', 'investigating', 'mitigated', 'resolved', 'closed']),
  note: z.string().trim().max(500).optional().default(''),
  assignedTo: z.string().trim().max(80).optional(),
  rootCause: z.string().trim().max(500).optional(),
  mitigation: z.string().trim().max(500).optional(),
});

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage', 'dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await opsRepo.getIncidentsSnapshot(), { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = issueSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Laporan masalah tidak valid.' }, { status: 400 });
  }
  const result = await opsRepo.createIssueAndIncident({ ...parsed.data, actor: auth.actor });
  return NextResponse.json(result, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage', 'dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Update insiden tidak valid.' }, { status: 400 });
  }
  const result = await opsRepo.updateIncident({ ...parsed.data, actor: auth.actor });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}
