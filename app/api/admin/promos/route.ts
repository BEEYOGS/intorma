import { NextResponse } from 'next/server';
import { z } from 'zod';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  code: z.string().trim().min(3).max(32).transform((v) => v.toUpperCase()),
  type: z.enum(['percent', 'flat']),
  value: z.number().finite().positive().max(100_000_000),
  min_order: z.number().finite().min(0).default(0),
  max_discount: z.number().finite().min(0).nullable().default(null),
  active: z.boolean().default(true),
});

const patchSchema = z.object({
  id: z.string().trim().min(1),
  active: z.boolean(),
});

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const promos = await storeRepo.getPromos(false);
  return NextResponse.json({ promos }, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Data promo tidak valid.' }, { status: 400 });
  }
  const d = parsed.data;
  if (d.type === 'percent' && d.value > 100) {
    return NextResponse.json({ error: 'Diskon persen maksimal 100%.' }, { status: 400 });
  }
  try {
    const promo = await storeRepo.createPromo({
      code: d.code,
      description: `Diskon kode ${d.code}`,
      type: d.type === 'flat' ? 'fixed' : 'percent',
      value: d.value,
      min_order: d.min_order,
      max_discount: d.max_discount,
      active: d.active,
      used_count: 0,
    });
    await storeRepo
      .addAudit(auth.actor, 'PROMO_CREATE', d.code, `Buat promo ${d.code} (${d.type}:${d.value})`)
      .catch(() => undefined);
    return NextResponse.json({ promo }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat promo.' },
      { status: 409 },
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input status promo tidak valid.' }, { status: 400 });
  }
  const updated = await storeRepo.updatePromoActive(parsed.data.id, parsed.data.active);
  if (!updated) return NextResponse.json({ error: 'Promo tidak ditemukan.' }, { status: 404 });
  await storeRepo
    .addAudit(auth.actor, 'PROMO_TOGGLE', updated.code, `Set aktif=${parsed.data.active}`)
    .catch(() => undefined);
  return NextResponse.json({ promo: updated });
}

export async function DELETE(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const url = new URL(req.url);
  const id = String(url.searchParams.get('id') ?? '').trim();
  if (!id) return NextResponse.json({ error: 'Parameter id wajib diisi.' }, { status: 400 });
  await storeRepo.deletePromo(id);
  await storeRepo
    .addAudit(auth.actor, 'PROMO_DELETE', id, `Hapus promo ${id}`)
    .catch(() => undefined);
  return NextResponse.json({ ok: true });
}
