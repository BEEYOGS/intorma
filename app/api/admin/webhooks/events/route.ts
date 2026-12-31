import { NextResponse } from 'next/server';
import { bloodWebhookBackoffSec } from '../../../../../server/lib/blood-wasm';
import { storeRepo } from '../../../../../server/store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage', 'dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const rawLimit = Number(new URL(req.url).searchParams.get('limit') ?? 40);
  const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.round(rawLimit))) : 40;

  const [events, ...backoffSteps] = await Promise.all([
    storeRepo.listWebhookEvents(limit).catch(() => []),
    bloodWebhookBackoffSec(1),
    bloodWebhookBackoffSec(2),
    bloodWebhookBackoffSec(3),
    bloodWebhookBackoffSec(4),
    bloodWebhookBackoffSec(5),
    bloodWebhookBackoffSec(6),
    bloodWebhookBackoffSec(7),
  ]);
  const lastReceivedByProvider: Record<string, string> = {};
  for (const ev of events) {
    if (!ev.provider || lastReceivedByProvider[ev.provider]) continue;
    lastReceivedByProvider[ev.provider] = ev.received_at;
  }

  return NextResponse.json(
    {
      events,
      total: events.length,
      lastReceivedByProvider,
      retryBackoffScheduleSec: backoffSteps.map((s) => s.seconds),
      backoffEngine: backoffSteps[0]?.engine ?? 'ts-fallback',
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
