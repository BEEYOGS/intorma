import { NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizeCode } from '../../../../../src/lib/format';
import { asStatus } from '../../../../../src/lib/status';
import { rolesHavePermission } from '../../../../../src/lib/rbac';
import { storeRepo } from '../../../../../server/store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const bulkSchema = z.object({
  codes: z.array(z.string().min(4).max(32)).min(1).max(100),
  action: z.enum(['mark_paid', 'set_status']),
  status: z.enum(['menunggu', 'dikerjakan', 'revisi', 'selesai', 'batal']).optional(),
});

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const raw = await req.json().catch(() => null);
  const parsed = bulkSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Payload bulk action tidak valid.' }, { status: 400 });
  }
  const { codes, action, status } = parsed.data;

  if (action === 'mark_paid' && !rolesHavePermission(auth.roles, 'payment:confirm')) {
    return NextResponse.json({ error: 'Akses ditolak: izin payment:confirm diperlukan.' }, { status: 403 });
  }
  if (action === 'set_status') {
    if (!rolesHavePermission(auth.roles, 'order:review')) {
      return NextResponse.json({ error: 'Akses ditolak: izin order:review diperlukan.' }, { status: 403 });
    }
    if (!status) {
      return NextResponse.json({ error: 'Status tujuan wajib diisi.' }, { status: 400 });
    }
  }

  let updated = 0;
  const failed: string[] = [];

  for (const rawCode of codes) {
    const code = normalizeCode(rawCode);
    try {
      const res =
        action === 'mark_paid'
          ? await storeRepo.updateOrder(code, { paid: true, payment_status: 'approved' })
          : await storeRepo.updateOrder(code, { status: asStatus(status!) });
      if (res) updated += 1;
      else failed.push(code);
    } catch {
      failed.push(code);
    }
  }

  await storeRepo
    .addAudit(
      auth.actor,
      'ORDER_BULK_UPDATE',
      `${updated}/${codes.length}`,
      `action=${action}${status ? ` status=${status}` : ''}`,
    )
    .catch(() => undefined);

  return NextResponse.json({ ok: true, updated, failed });
}
