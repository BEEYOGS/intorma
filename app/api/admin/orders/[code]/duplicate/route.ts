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

  const service = (await storeRepo.getServices(true)).find((s) => s.id === existing.service_id);
  if (!service) {
    return NextResponse.json(
      { error: 'Layanan pesanan asal tidak ditemukan; duplikat tidak dapat dibuat.' },
      { status: 409 },
    );
  }

  const created = await storeRepo.createOrder({
    service,
    name: existing.name,
    wa: existing.wa,
    brief: existing.brief,
    fileLink: existing.file_link,
    fileName: existing.file_name,
    qty: existing.qty,
    widthCm: existing.width_cm,
    heightCm: existing.height_cm,
    unitRate: existing.unit_rate,
    subtotal: existing.subtotal,
    discountAmount: existing.discount_amount,
    promoCode: '',
    total: existing.price,
    deadlineAt: null,
    snapshot: existing.snapshot,
    orderType: existing.order_type,
    fileStatus: existing.file_status,
    specSummary: existing.spec_summary,
  });

  await storeRepo
    .addAudit(auth.actor, 'ORDER_DUPLICATED', created.code, `Duplikat dari ${existing.code}`)
    .catch(() => undefined);

  return NextResponse.json({ order: created }, { status: 201 });
}
