import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../../../server/store';
import { generateSpkPdfBytes } from '../../../../../../server/lib/spk-pdf';
import { normalizeCode } from '../../../../../../src/lib/format';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const auth = await authorizeNextAdmin(req, ['production:view_queue', 'design:final_check', 'order:review']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { code: rawCode } = await context.params;
  const code = normalizeCode(rawCode);
  const order = await storeRepo.getOrderByCode(code);
  if (!order) {
    return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  const proofs = await storeRepo.getOrderProofs(code, 50);
  const approved = [...proofs].reverse().find((p) => p.status === 'disetujui') ?? null;
  const bytes = await generateSpkPdfBytes(order, approved);

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="SPK-${order.code}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
