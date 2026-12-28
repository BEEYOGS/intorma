import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidCode, normalizeCode } from '../../../../../../src/lib/format';
import { sanitizeWorkflowPatch } from '../../../../../../src/lib/workflow';
import { buildDriveFolderName, normalizeDesignerCode } from '../../../../../../src/lib/spk-folder';
import { storeRepo } from '../../../../../../server/store';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  design_stage: z.enum(['brief', 'desain', 'verifikasi', 'revisi', 'siap', 'tidak_wajib']).optional(),
  designer: z.string().max(40).optional(),
  design_note: z.string().max(1000).optional(),
  preflight_note: z.string().max(500).optional(),
  folder_url: z.string().max(500).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['design:final_check']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { code: rawCode } = await context.params;
  const code = normalizeCode(String(rawCode ?? ''));
  if (!isValidCode(code)) {
    return NextResponse.json({ error: 'Kode pesanan tidak valid.' }, { status: 400 });
  }
  const existing = await storeRepo.getOrderByCode(code);
  if (!existing) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const raw = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Data workflow tidak valid.' }, { status: 400 });
  }
  const designer =
    parsed.data.designer !== undefined
      ? normalizeDesignerCode(parsed.data.designer)
      : existing.workflow.designer;
  const nextWorkflow = sanitizeWorkflowPatch(
    {
      ...parsed.data,
      designer,
    },
    existing.workflow,
    auth.actor,
    code,
  );
  if (typeof nextWorkflow === 'string') {
    return NextResponse.json({ error: nextWorkflow }, { status: 400 });
  }
  const updated = await storeRepo.updateOrder(code, { workflow: nextWorkflow });
  const folderName = buildDriveFolderName(existing.name, designer);
  await storeRepo
    .addAudit(
      auth.actor,
      'WORKFLOW_UPDATE',
      code,
      `Tahap=${nextWorkflow.design_stage} · Desainer=${designer || '-'} · Folder=${folderName}`,
    )
    .catch(() => undefined);

  return NextResponse.json({ order: updated, folderName });
}
