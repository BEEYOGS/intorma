import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../../server/store';
import { normalizeProofFeedback, proofFeedbackError } from '../../../../../src/lib/proofs';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token: rawToken } = await context.params;
  const token = String(rawToken ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{24,64}$/.test(token)) {
    return NextResponse.json({ error: 'Token ACC tidak valid.' }, { status: 400 });
  }
  const target = await storeRepo.getOrderProofByApprovalToken(token);
  if (!target) {
    return NextResponse.json({ error: 'Tautan ACC tidak ditemukan.' }, { status: 404 });
  }
  const existing = await storeRepo.getOrderByCode(target.order_code);
  if (!existing) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  if (existing.status === 'batal') {
    return NextResponse.json({ error: 'Pesanan ini sudah dibatalkan.' }, { status: 409 });
  }
  if (target.status !== 'menunggu') {
    return NextResponse.json({ error: 'Proof ini sudah diputuskan dan terkunci.' }, { status: 409 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const decision = String(body?.decision ?? '');
  if (decision !== 'approve' && decision !== 'revisi') {
    return NextResponse.json({ error: 'Pilih setuju cetak atau ajukan revisi.' }, { status: 400 });
  }
  const feedback = normalizeProofFeedback(body?.feedback);
  const allProofs = await storeRepo.getOrderProofs(target.order_code);
  const revisionQuota = target.revision_quota ?? 3;
  const revisionUsed = allProofs.filter((p) => p.status === 'revisi').length;

  if (decision === 'revisi') {
    const err = proofFeedbackError(feedback);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    if (revisionUsed >= revisionQuota) {
      return NextResponse.json(
        { error: `Kuota revisi (${revisionQuota}x) sudah habis. Hubungi studio.` },
        { status: 409 },
      );
    }
  }

  const proof = await storeRepo.decideOrderProof({
    orderCode: target.order_code,
    proofId: target.id,
    decision,
    feedback: decision === 'revisi' ? feedback : '',
  });
  if (!proof) {
    return NextResponse.json({ error: 'Proof sudah diputuskan.' }, { status: 409 });
  }

  if (decision === 'approve' && existing.workflow.design_stage !== 'tidak_wajib') {
    const nowIso = new Date().toISOString();
    await storeRepo.updateOrder(target.order_code, {
      workflow: {
        ...existing.workflow,
        design_stage: 'siap',
        verified_at: nowIso,
        verified_by: 'pelanggan (ACC)',
        history: [
          ...(existing.workflow.history ?? []),
          {
            at: nowIso,
            actor: 'pelanggan (ACC)',
            from: existing.workflow.design_stage,
            to: 'siap' as const,
            note: `Proof v${proof.version} disetujui via gerbang ACC`,
          },
        ].slice(-40),
        updated_at: nowIso,
      },
    });
  }

  await storeRepo.addAudit(
    'pelanggan (ACC)',
    decision === 'approve' ? 'PROOF_APPROVED_TOKEN' : 'PROOF_REVISION_TOKEN',
    target.order_code,
    decision === 'approve'
      ? `Proof v${proof.version} disetujui & file dikunci`
      : `Proof v${proof.version} revisi (${revisionUsed + 1}/${revisionQuota})`,
  );

  const nextUsed = decision === 'revisi' ? revisionUsed + 1 : revisionUsed;
  return NextResponse.json({
    approval: {
      order_code: existing.code,
      service_label: existing.service_label,
      customer_name: existing.name,
      version: proof.version,
      mockup_url: proof.file_link,
      studio_note: proof.note,
      status: proof.status,
      customer_note: proof.feedback,
      locked_file_url: proof.locked_file_url ?? null,
      approved_at: proof.decided_at ?? null,
      created_at: proof.created_at,
      revision_quota: revisionQuota,
      revision_used: nextUsed,
      revision_remaining: Math.max(0, revisionQuota - nextUsed),
    },
  });
}
