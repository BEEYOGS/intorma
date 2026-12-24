import { NextResponse } from 'next/server';
import { fetchGowaChats, lookupWhatsAppStatus } from '../../../../../../server/gateways/whatsapp';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(req.url);
  const limit = Number(url.searchParams.get('limit') ?? 20);
  const [status, list] = await Promise.all([
    lookupWhatsAppStatus(),
    fetchGowaChats(Number.isFinite(limit) ? limit : 20),
  ]);

  return NextResponse.json(
    { status, ...list },
    { headers: { 'cache-control': 'no-store' } },
  );
}
