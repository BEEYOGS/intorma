import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { buildTrackingTimeline } from '../../../../src/lib/tracking-timeline';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token: rawToken } = await context.params;
  const token = String(rawToken ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{24,64}$/.test(token)) {
    return NextResponse.json({ error: 'Token tracking tidak valid.' }, { status: 400 });
  }
  const order = await storeRepo.getOrderByAccessToken(token);
  if (!order) {
    return NextResponse.json({ error: 'Tautan tracking tidak ditemukan.' }, { status: 404 });
  }
  const [latest] = await storeRepo.getOrderProofs(order.code, 1);
  const timeline = buildTrackingTimeline(order, latest?.status ?? null);

  return NextResponse.json(
    {
      order: {
        code: order.code,
        service_label: order.service_label,
        category: order.category,
        customer_name: order.name,
        status: order.status,
        paid: order.paid,
        payment_status: order.payment_status,
        qty: order.qty,
        width_cm: order.width_cm,
        height_cm: order.height_cm,
        unit_label: order.unit_label,
        deadline_at: order.deadline_at,
        design_stage: order.workflow.design_stage,
        qc_status: order.qc.status,
        proof_status: latest?.status ?? null,
        pickup_handed: order.pickup?.handed ?? 0,
        pickup_total: order.qty && order.qty > 0 ? order.qty : 1,
        production_tasks: (order.production_tasks ?? []).map((t) => ({ label: t.label, done: t.done })),
        created_at: order.created_at,
        updated_at: order.updated_at,
      },
      timeline,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
