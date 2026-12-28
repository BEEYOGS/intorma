import { NextResponse } from 'next/server';
import { z } from 'zod';
import { opsRepo } from '../../../../../../server/lib/ops-store';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const postSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('clock'),
    eventType: z.enum(['clock_in', 'clock_out', 'break_start', 'break_end']),
    note: z.string().trim().max(200).optional(),
  }),
  z.object({
    kind: z.literal('adjustment'),
    eventType: z.enum(['clock_in', 'clock_out', 'break_start', 'break_end']),
    adjustedEventAt: z
      .string()
      .trim()
      .min(8)
      .max(60)
      .refine((value) => Number.isFinite(Date.parse(value)), { message: 'Waktu koreksi absensi tidak valid.' }),
    reason: z.string().trim().min(5).max(300),
  }),
]);

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await opsRepo.getMyAttendance(auth.actor), { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Payload tidak valid.' }, { status: 400 });
  }
  const body = parsed.data;
  if (body.kind === 'clock') {
    const r = await opsRepo.selfClock({ eventType: body.eventType, note: body.note, actor: auth.actor });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { status: 201 });
  }
  const r = await opsRepo.selfRequestAdjustment({
    eventType: body.eventType,
    adjustedEventAt: body.adjustedEventAt,
    reason: body.reason,
    actor: auth.actor,
  });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r, { status: 201 });
}
