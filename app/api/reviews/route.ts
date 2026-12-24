import { NextResponse } from 'next/server';
import { z } from 'zod';
import { storeRepo } from '../../../server/store';

export const dynamic = 'force-dynamic';

const createReviewSchema = z.object({
  orderCode: z.string().trim().max(40).optional(),
  name: z.string().trim().min(2).max(80),
  role: z.string().trim().max(60).default('Pelanggan'),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(800),
});

export async function GET() {
  const reviews = await storeRepo.getReviews(true).catch(() => []);
  return NextResponse.json({ reviews }, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = createReviewSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Lengkapi nama, rating (1–5), dan komentar.' }, { status: 400 });
  }
  const review = await storeRepo.createReview({
    orderCode: parsed.data.orderCode || undefined,
    name: parsed.data.name,
    role: parsed.data.role || 'Pelanggan',
    rating: parsed.data.rating,
    comment: parsed.data.comment,
  });
  return NextResponse.json({ review }, { status: 201 });
}
