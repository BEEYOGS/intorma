import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../../../server/store';
import { normalizeCode } from '../../../../../../src/lib/format';
import { sanitizeWorkflowPatch } from '../../../../../../src/lib/workflow';
import { adminFieldPatchRequestSchema } from '../../../../../../server/lib/request-schemas';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['field:update']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const raw = await req.json().catch(() => null);
  const parsedBody = adminFieldPatchRequestSchema.safeParse(raw);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? 'Data tugas lapangan tidak valid.' },
      { status: 400 },
    );
  }
  const { code: rawCode } = await context.params;
  const code = normalizeCode(rawCode);
  const existing = await storeRepo.getOrderByCode(code);
  if (!existing) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const nextWorkflow = sanitizeWorkflowPatch({ field: parsedBody.data.field }, existing.workflow, auth.actor, code);
  if (typeof nextWorkflow === 'string') {
    return NextResponse.json({ error: nextWorkflow }, { status: 400 });
  }
  const updated = await storeRepo.updateOrder(code, { workflow: nextWorkflow });
  if (!updated) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  await storeRepo.addAudit(auth.actor, 'ORDER_FIELD_UPDATED', code, `status_lapangan=${updated.workflow.field.status}`);
  return NextResponse.json({ order: updated });
}
