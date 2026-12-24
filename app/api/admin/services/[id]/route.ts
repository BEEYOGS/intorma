import { NextResponse } from 'next/server';
import { z } from 'zod';
import { storeRepo } from '../../../../../server/store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';
import type { Service } from '../../../../../src/lib/types';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.enum(['design', 'print', 'other']).optional(),
  blurb: z.string().trim().max(400).optional(),
  price_from: z.number().finite().min(0).max(100_000_000).optional(),
  pricing_model: z
    .enum(['area', 'fixed', 'flat', 'per_unit', 'tiered', 'custom'])
    .optional(),
  unit: z.string().trim().max(30).optional(),
  days: z.number().int().min(1).max(60).optional(),
  active: z.boolean().optional(),
});

function normalizePricingModel(
  value: 'area' | 'fixed' | 'flat' | 'per_unit' | 'tiered' | 'custom',
): Service['pricing_model'] {
  if (value === 'area') return 'area';
  if (value === 'per_unit') return 'per_unit';
  return 'flat';
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const raw = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Perubahan layanan tidak valid.' }, { status: 400 });
  }
  const { unit, pricing_model, ...rest } = parsed.data;
  const patch: Partial<Service> = {
    ...rest,
    ...(unit !== undefined ? { unit_label: unit } : {}),
    ...(pricing_model !== undefined
      ? { pricing_model: normalizePricingModel(pricing_model) }
      : {}),
  };
  const updated = await storeRepo.updateService(id, patch);
  if (!updated) {
    return NextResponse.json({ error: 'Layanan tidak ditemukan.' }, { status: 404 });
  }
  await storeRepo
    .addAudit(auth.actor, 'SERVICE_UPDATE', id, `Ubah layanan ${updated.name}`)
    .catch(() => undefined);
  return NextResponse.json({ service: updated });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  await storeRepo.deleteService(id);
  await storeRepo
    .addAudit(auth.actor, 'SERVICE_DELETE', id, `Hapus layanan ${id}`)
    .catch(() => undefined);
  return NextResponse.json({ ok: true });
}
