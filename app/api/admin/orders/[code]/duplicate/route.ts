import { NextResponse } from 'next/server';
import { isValidCode, normalizeCode } from '../../../../../../src/lib/format';
import { storeRepo } from '../../../../../../server/store';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['order:review']);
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

  const created = await storeRepo.createOrder({
    name: existing.name,
    wa: existing.wa,
    service_id: existing.service_id,
    service_label: existing.service_label,
    category: existing.category,
    qty: existing.qty,
    note: existing.note ? `[Duplikat dari ${existing.code}] ${existing.note}` : `[Duplikat dari ${existing.code}]`,
    price: existing.price,
    specs: existing.specs,
    source: 'REPEAT',
  });

  await storeRepo
    .addAudit(auth.actor, 'ORDER_DUPLICATED', created.code, `Duplikat dari ${existing.code}`)
    .catch(() => undefined);

  return NextResponse.json({ order: created }, { status: 201 });
}
