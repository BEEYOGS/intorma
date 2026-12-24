import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sendWhatsAppMessage } from '../../../../../../server/gateways/whatsapp';
import { storeRepo } from '../../../../../../server/store';
import { normalizeWA } from '../../../../../../src/lib/format';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  phone: z.string().min(6).max(32),
  message: z.string().min(1).max(3500),
});

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Payload tidak valid.' },
      { status: 400 },
    );
  }

  const recipient = normalizeWA(parsed.data.phone);
  if (!recipient) {
    return NextResponse.json({ ok: false, error: 'Nomor WhatsApp tujuan tidak valid.' }, { status: 400 });
  }

  const result = await sendWhatsAppMessage(recipient, parsed.data.message.trim());
  await storeRepo
    .addAudit(auth.actor, 'WA_ADMIN_SEND', recipient, `${result.provider} · ${result.ok ? 'OK' : result.error ?? 'FAIL'}`)
    .catch(() => undefined);

  return NextResponse.json(result, {
    status: result.ok ? 200 : 502,
    headers: { 'cache-control': 'no-store' },
  });
}
