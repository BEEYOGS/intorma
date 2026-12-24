import { NextResponse } from 'next/server';
import { fetchGowaLoginQr, lookupWhatsAppStatus } from '../../../../../../server/gateways/whatsapp';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [status, qr] = await Promise.all([
    lookupWhatsAppStatus(),
    fetchGowaLoginQr(),
  ]);

  return NextResponse.json(
    { status, qr },
    { headers: { 'cache-control': 'no-store' } },
  );
}
