import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token: rawToken } = await context.params;
  const token = String(rawToken ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{24,64}$/.test(token)) {
    return NextResponse.json({ error: 'Token ACC tidak valid.' }, { status: 400 });
  }
  const proof = await storeRepo.getOrderProofByApprovalToken(token);
  if (!proof) {
    return NextResponse.json({ error: 'Tautan ACC tidak ditemukan.' }, { status: 404 });
  }
  const [order, allProofs] = await Promise.all([
    storeRepo.getOrderByCode(proof.order_code),
    storeRepo.getOrderProofs(proof.order_code),
  ]);
  if (!order) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const revisionQuota = proof.revision_quota ?? 3;
  const revisionUsed = allProofs.filter((p) => p.status === 'revisi').length;

  return NextResponse.json(
    {
      approval: {
        order_code: order.code,
        service_label: order.service_label,
        customer_name: order.name,
        version: proof.version,
        mockup_url: proof.file_link,
        studio_note: proof.note,
        status: proof.status,
        customer_note: proof.feedback,
        locked_file_url: proof.locked_file_url ?? null,
        approved_at: proof.decided_at ?? null,
        created_at: proof.created_at,
        revision_quota: revisionQuota,
        revision_used: revisionUsed,
        revision_remaining: Math.max(0, revisionQuota - revisionUsed),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
