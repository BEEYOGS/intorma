import { NextResponse } from 'next/server';
import { z } from 'zod';
import { normalizeCode } from '../../../../../src/lib/format';
import { asStatus, canTransition } from '../../../../../src/lib/status';
import { blokirMulaiProduksi, blokirPenyelesaianSpk } from '../../../../../src/lib/spk-engine';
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
  const errors: Record<string, string> = {};

  for (const rawCode of codes) {
    const code = normalizeCode(rawCode);
    try {
      if (action === 'mark_paid') {
        const res = await storeRepo.updateOrder(code, { paid: true, payment_status: 'approved' });
        if (res) updated += 1;
        else {
          failed.push(code);
          errors[code] = 'Pesanan tidak ditemukan.';
        }
        continue;
      }

      const targetStatus = asStatus(status!);
      const existing = await storeRepo.getOrderByCode(code);
      if (!existing) {
        failed.push(code);
        errors[code] = 'Pesanan tidak ditemukan.';
        continue;
      }
      if (!canTransition(existing.status, targetStatus)) {
        failed.push(code);
        errors[code] = `Transisi ${existing.status} -> ${targetStatus} tidak valid.`;
        continue;
      }
      if (targetStatus === 'dikerjakan' || targetStatus === 'selesai') {
        const paymentBlocker = blokirMulaiProduksi(existing);
        if (paymentBlocker) {
          failed.push(code);
          errors[code] = paymentBlocker;
          continue;
        }
      }
      if (targetStatus === 'selesai') {
        const [latestProof] = await storeRepo.getOrderProofs(code, 1);
        const completionBlocker = blokirPenyelesaianSpk(existing, {
          proofStatus: latestProof?.status,
        });
        if (completionBlocker) {
          failed.push(code);
          errors[code] = completionBlocker;
          continue;
        }
      }
      const res = await storeRepo.updateOrder(code, { status: targetStatus });
      if (res) updated += 1;
      else {
        failed.push(code);
        errors[code] = 'Gagal memperbarui pesanan.';
      }
    } catch {
      failed.push(code);
      errors[code] = 'Terjadi kesalahan saat memperbarui pesanan.';
    }
  }

  await storeRepo
    .addAudit(
      auth.actor,
      'ORDER_BULK_UPDATE',
      `${updated}/${codes.length}`,
      `action=${action}${status ? ` status=${status}` : ''}${failed.length ? ` blocked=${failed.length}` : ''}`,
    )
    .catch(() => undefined);

  return NextResponse.json({ ok: true, updated, failed, errors });
}
