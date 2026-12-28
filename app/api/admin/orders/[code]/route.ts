import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../../server/store';
import { normalizeCode } from '../../../../../src/lib/format';
import { asStatus, canTransition } from '../../../../../src/lib/status';
import { blokirMulaiProduksi, blokirPenyelesaianSpk } from '../../../../../src/lib/spk-engine';
import { workflowCompletionBlocker } from '../../../../../src/lib/workflow';
import { qcCompletionBlocker } from '../../../../../src/lib/qc';
import { rolesHavePermission } from '../../../../../src/lib/rbac';
import { adminOrderPatchRequestSchema } from '../../../../../server/lib/request-schemas';
import type { PaymentReviewStatus } from '../../../../../src/lib/types';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { code: rawCode } = await context.params;
  const code = normalizeCode(rawCode);
  const order = await storeRepo.getOrderByCode(code);
  if (!order) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const isFieldOnly =
    rolesHavePermission(auth.roles, 'field:view') &&
    !rolesHavePermission(auth.roles, 'order:review') &&
    !rolesHavePermission(auth.roles, 'production:view_queue') &&
    !rolesHavePermission(auth.roles, 'design:final_check');
  if (isFieldOnly && !order.workflow.field.enabled) {
    return NextResponse.json({ error: 'Akses ditolak: pesanan ini tidak memiliki tugas lapangan.' }, { status: 403 });
  }
  return NextResponse.json({ order }, { headers: { 'cache-control': 'no-store' } });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const raw = await req.json().catch(() => null);
  const parsed = adminOrderPatchRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Perubahan pesanan tidak valid.' },
      { status: 400 },
    );
  }
  const body = parsed.data;
  const touchesPayment = body.paid !== undefined || body.payment_status !== undefined;
  const touchesOrderReview =
    body.status !== undefined ||
    body.forceStatus !== undefined ||
    body.price !== undefined ||
    body.admin_note !== undefined ||
    body.deadline_at !== undefined ||
    body.priority !== undefined;

  if (touchesPayment && !rolesHavePermission(auth.roles, 'payment:confirm')) {
    return NextResponse.json({ error: 'Akses ditolak: tidak punya izin konfirmasi pembayaran.' }, { status: 403 });
  }
  if (touchesOrderReview && !rolesHavePermission(auth.roles, 'order:review')) {
    return NextResponse.json({ error: 'Akses ditolak: tidak punya izin mengubah pesanan.' }, { status: 403 });
  }

  const { code: rawCode } = await context.params;
  const code = normalizeCode(rawCode);
  const existing = await storeRepo.getOrderByCode(code);
  if (!existing) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }

  const requestedStatus = body.status ? asStatus(body.status) : existing.status;
  if (body.status && requestedStatus !== existing.status) {
    if (!canTransition(existing.status, requestedStatus) && !body.forceStatus) {
      return NextResponse.json(
        { error: `Transisi dari ${existing.status} ke ${requestedStatus} tidak valid.` },
        { status: 400 },
      );
    }
    const effectivePaid = typeof body.paid === 'boolean' ? body.paid : existing.paid;
    const effectivePs = (body.payment_status ?? existing.payment_status) as PaymentReviewStatus;
    if (requestedStatus === 'dikerjakan' || requestedStatus === 'selesai') {
      const blocker = blokirMulaiProduksi({ paid: effectivePaid, payment_status: effectivePs });
      if (blocker) return NextResponse.json({ error: blocker }, { status: 409 });
    }
  }
  if (requestedStatus === 'selesai') {
    const [latestProof] = await storeRepo.getOrderProofs(code, 1);
    const completionBlocker = blokirPenyelesaianSpk(
      { workflow: existing.workflow, qc: existing.qc },
      { proofStatus: latestProof?.status },
    );
    if (completionBlocker) {
      if (workflowCompletionBlocker(existing.workflow)) {
        return NextResponse.json(
          { error: completionBlocker, designStage: existing.workflow.design_stage },
          { status: 409 },
        );
      }
      if (qcCompletionBlocker(existing.qc)) {
        return NextResponse.json(
          { error: completionBlocker, qcStatus: existing.qc.status },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: completionBlocker }, { status: 409 });
    }
  }

  const updated = await storeRepo.updateOrder(code, {
    status: body.status ? asStatus(body.status) : undefined,
    paid: typeof body.paid === 'boolean' ? body.paid : undefined,
    payment_status: body.payment_status as PaymentReviewStatus | undefined,
    price:
      body.price !== undefined
        ? body.price === null || body.price === ''
          ? null
          : Math.round(body.price)
        : undefined,
    admin_note: body.admin_note,
    deadline_at: body.deadline_at !== undefined ? body.deadline_at || null : undefined,
    priority: body.priority,
  });
  if (!updated) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }

  if (existing.price !== updated.price) {
    await storeRepo.addAudit(auth.actor, 'ORDER_PRICE_CHANGED', code, `${existing.price ?? 'kosong'} -> ${updated.price ?? 'kosong'}`);
  }
  if (existing.paid !== updated.paid || existing.payment_status !== updated.payment_status) {
    await storeRepo.addAudit(auth.actor, 'ORDER_PAYMENT_CHANGED', code, `paid=${String(existing.paid)}->${String(updated.paid)}`);
  }
  if ((existing.deadline_at ?? null) !== (updated.deadline_at ?? null)) {
    await storeRepo.addAudit(auth.actor, 'ORDER_DEADLINE_CHANGED', code, `${existing.deadline_at ?? 'kosong'} -> ${updated.deadline_at ?? 'kosong'}`);
  }
  await storeRepo.addAudit(auth.actor, 'ORDER_UPDATED', code, `status=${updated.status}, paid=${String(updated.paid)}`);

  return NextResponse.json({ order: updated });
}
