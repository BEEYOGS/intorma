import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../../../server/store';
import { configRepo } from '../../../../../../server/lib/config-store';
import { normalizeCode } from '../../../../../../src/lib/format';
import {
  latestProof,
  normalizeProofLink,
  normalizeProofNote,
  proofLinkError,
  proofNoteError,
} from '../../../../../../src/lib/proofs';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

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
  const proofs = await storeRepo.getOrderProofs(code);
  return NextResponse.json(
    { proofs, latest: latestProof(proofs) },
    { headers: { 'cache-control': 'no-store' } },
  );
}

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['design:final_check', 'order:review']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { code: rawCode } = await context.params;
  const code = normalizeCode(rawCode);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const fileLink = normalizeProofLink(body?.fileLink);
  const linkErr = proofLinkError(fileLink);
  if (linkErr) return NextResponse.json({ error: linkErr }, { status: 400 });
  const note = normalizeProofNote(body?.note);
  const noteErr = proofNoteError(note);
  if (noteErr) return NextResponse.json({ error: noteErr }, { status: 400 });

  const configuredQuota = await configRepo
    .resolveValue('design.default_revision_quota')
    .then((r) => Number(r.value))
    .catch(() => 3);
  const defaultQuota = Number.isFinite(configuredQuota) && configuredQuota >= 0 ? Math.min(20, Math.floor(configuredQuota)) : 3;
  const rawQuota = body?.revisionQuota;
  const quota =
    rawQuota !== undefined && rawQuota !== null && rawQuota !== ''
      ? Math.max(0, Math.min(20, Math.floor(Number(rawQuota))))
      : defaultQuota;

  const existing = await storeRepo.getOrderByCode(code);
  if (!existing) return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  if (existing.status === 'selesai' || existing.status === 'batal') {
    return NextResponse.json({ error: 'Pesanan sudah ditutup.' }, { status: 409 });
  }
  const proofs = await storeRepo.getOrderProofs(code);
  if (latestProof(proofs)?.status === 'menunggu') {
    return NextResponse.json({ error: 'Proof terakhir masih menunggu keputusan pelanggan.' }, { status: 409 });
  }
  const proof = await storeRepo.createOrderProof({
    orderCode: code,
    fileLink,
    note,
    revisionQuota: Number.isFinite(quota) ? quota : 3,
  });
  const approvalUrl = proof.approval_token ? `/acc/${proof.approval_token}` : undefined;
  await storeRepo.addAudit(auth.actor, 'PROOF_PUBLISHED', code, `Proof v${proof.version} dikirim`);
  return NextResponse.json({ proof, proofs: [...proofs, proof], approvalUrl }, { status: 201 });
}
