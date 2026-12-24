import { NextResponse } from 'next/server';
import { getEnv } from '../../../../server/env';
import { sendWhatsAppMessage, verifyWebhookSecret } from '../../../../server/gateways/whatsapp';
import { processPendingNotifications } from '../../../../server/lib/notification-queue';
import { getPgSql } from '../../../../server/store';

export const dynamic = 'force-dynamic';

function isAuthorized(req: Request): boolean {
  const env = getEnv();
  if (!env.cronSecret) return false;
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return Boolean(token) && verifyWebhookSecret(token, env.cronSecret);
}

async function handle(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized cron trigger.' }, { status: 401 });
  }
  const sql = getPgSql();
  if (!sql) {
    return NextResponse.json({ ok: true, skipped: 'Database belum terhubung.' });
  }
  const env = getEnv();
  if (!env.waConfigured) {
    return NextResponse.json({ ok: true, skipped: 'Gateway WhatsApp belum dikonfigurasi.' });
  }
  try {
    const result = await processPendingNotifications(sql, async (item) => {
      const text =
        typeof item.payload_json?.message === 'string' && item.payload_json.message.trim()
          ? item.payload_json.message
          : `[in.torma] Notifikasi ${item.template_key}`;
      const res = await sendWhatsAppMessage(item.target_phone, text);
      return res.ok ? { ok: true } : { ok: false, error: res.error ?? 'WA send failed' };
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memproses antrean.' },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  return handle(req);
}

export async function POST(req: Request) {
  return handle(req);
}
