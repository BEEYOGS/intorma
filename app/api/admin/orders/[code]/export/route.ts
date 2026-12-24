import { NextResponse } from 'next/server';
import { computePaymentBalance } from '../../../../../../src/lib/dp-payment';
import { isValidCode, normalizeCode } from '../../../../../../src/lib/format';
import { buildDriveFolderName } from '../../../../../../src/lib/spk-folder';
import { storeRepo } from '../../../../../../server/store';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { code: rawCode } = await context.params;
  const code = normalizeCode(String(rawCode ?? ''));
  if (!isValidCode(code)) {
    return NextResponse.json({ error: 'Kode pesanan tidak valid.' }, { status: 400 });
  }
  const order = await storeRepo.getOrderByCode(code);
  if (!order) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const [proofs, messages] = await Promise.all([
    storeRepo.getOrderProofs(code),
    storeRepo.getOrderMessages(code),
  ]);
  const payload = {
    exportedAt: new Date().toISOString(),
    brand: 'in.torma',
    folderName: buildDriveFolderName(order.name, order.workflow.designer),
    payment: computePaymentBalance({ total: order.price, paid: order.paid }),
    order,
    proofs,
    messages,
  };
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="intorma-${code}.json"`,
      'cache-control': 'no-store',
    },
  });
}
