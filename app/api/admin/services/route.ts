import { NextResponse } from 'next/server';
import { z } from 'zod';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';
import type { Service } from '../../../../src/lib/types';

export const dynamic = 'force-dynamic';

const createServiceSchema = z.object({
  id: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  category: z.enum(['design', 'print', 'other']),
  blurb: z.string().trim().max(400).default(''),
  price_from: z.number().finite().min(0).max(100_000_000),
  pricing_model: z
    .enum(['area', 'fixed', 'flat', 'per_unit', 'tiered', 'custom'])
    .default('flat'),
  unit: z.string().trim().max(30).default('pcs'),
  days: z.number().int().min(1).max(60).default(3),
  active: z.boolean().default(true),
});

function normalizePricingModel(
  value: 'area' | 'fixed' | 'flat' | 'per_unit' | 'tiered' | 'custom',
): Service['pricing_model'] {
  if (value === 'area') return 'area';
  if (value === 'per_unit') return 'per_unit';
  return 'flat';
}

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const services = await storeRepo.getServices(true);
  return NextResponse.json({ services }, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = createServiceSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Data layanan tidak valid.' }, { status: 400 });
  }
  const d = parsed.data;
  const existing = await storeRepo.getServices(true);
  const service: Service = {
    id: d.id,
    name: d.name,
    category: d.category,
    blurb: d.blurb || 'Layanan desain & cetak in.torma.',
    pricing_model: normalizePricingModel(d.pricing_model),
    unit_label: d.unit,
    price_from: d.price_from,
    min_price: d.price_from,
    min_qty: 1,
    max_qty: 10000,
    round_to: 0,
    min_area_m2: 1,
    requires_file: false,
    days: d.days,
    sort: existing.length + 1,
    active: d.active,
    price_note: '',
    option_groups: [],
  };
  try {
    const created = await storeRepo.createService(service);
    await storeRepo
      .addAudit(auth.actor, 'SERVICE_CREATE', d.id, `Tambah layanan ${d.name} (${service.pricing_model})`)
      .catch(() => undefined);
    return NextResponse.json({ service: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat layanan.' },
      { status: 409 },
    );
  }
}
