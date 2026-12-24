import { NextResponse } from 'next/server';
import { getEnv } from '../../../../server/env';
import { storeRepo } from '../../../../server/store';
import { isMidtransSettled, verifyMidtransSignature } from '../../../../server/gateways/midtrans';
import { orderCodeFromMidtransId } from '../../../../src/lib/gateway-config';
import { isValidCode } from '../../../../src/lib/format';
import { kunciEventMidtrans } from '../../../../src/lib/idempotency';
import { midtransWebhookRequestSchema } from '../../../../server/lib/request-schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const env = getEnv();
  if (!env.midtrans.enabled) {
    return NextResponse.json({ ok: false, error: 'Midtrans nonaktif.' }, { status: 503 });
  }
  const raw = await req.json().catch(() => null);
  const parsed = midtransWebhookRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Payload tidak valid.' },
      { status: 400 },
    );
  }
  const { order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: signature } = parsed.data;
  if (!verifyMidtransSignature(orderId, statusCode, grossAmount, signature)) {
    return NextResponse.json({ ok: false, error: 'Signature tidak cocok.' }, { status: 403 });
  }
  const orderCode = orderCodeFromMidtransId(orderId);
  if (!isValidCode(orderCode)) {
    return NextResponse.json({ ok: false, error: 'Referensi transaksi tidak valid.' }, { status: 400 });
  }
  const eventKey = kunciEventMidtrans({ orderCode, orderId, statusCode, grossAmount });
  if (!eventKey) {
    return NextResponse.json({ ok: false, error: 'Event key tidak valid.' }, { status: 400 });
  }
  const recorded = await storeRepo.recordWebhookEvent({
    provider: 'midtrans',
    eventKey,
    orderCode,
    orderIdUsed: orderId,
    statusCode,
    transactionStatus: String((raw as Record<string, unknown>)?.transaction_status ?? ''),
  });
  if (!recorded) {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  const txStatus = String((raw as Record<string, unknown>)?.transaction_status ?? '');
  const fraudStatus = String((raw as Record<string, unknown>)?.fraud_status ?? '');
  if (isMidtransSettled(txStatus, fraudStatus)) {
    const settled = await storeRepo.settleMidtransOrder(orderCode, orderId);
    if (settled?.newlySettled) {
      await storeRepo.addAudit('midtrans', 'PAYMENT_SETTLED', orderCode, orderId);
    }
  }
  return NextResponse.json({ ok: true });
}
