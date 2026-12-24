import { NextResponse } from 'next/server';
import { z } from 'zod';
import { storeRepo } from '../../../../../server/store';
import type { Review } from '../../../../../src/lib/types';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  approved: z.boolean().optional(),
  reply: z.string().max(1000).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['reviews:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const raw = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input moderasi ulasan tidak valid.' }, { status: 400 });
  }
  let review: Review | null = null;
  if (typeof parsed.data.approved === 'boolean') {
    review = await storeRepo.moderateReview(id, parsed.data.approved);
    if (!review) return NextResponse.json({ error: 'Ulasan tidak ditemukan.' }, { status: 404 });
    await storeRepo
      .addAudit(auth.actor, 'REVIEW_MODERATE', id, `approved=${parsed.data.approved}`)
      .catch(() => undefined);
  }
  if (typeof parsed.data.reply === 'string') {
    review = await storeRepo.replyToReview(id, parsed.data.reply);
    if (!review) return NextResponse.json({ error: 'Ulasan tidak ditemukan.' }, { status: 404 });
    await storeRepo
      .addAudit(auth.actor, 'REVIEW_REPLY', id, 'Balas ulasan pelanggan.')
      .catch(() => undefined);
  }
  if (!review) {
    return NextResponse.json({ error: 'Tidak ada perubahan yang dikirim.' }, { status: 400 });
  }
  return NextResponse.json({ review });
}
