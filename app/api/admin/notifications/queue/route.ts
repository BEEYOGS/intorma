import { NextResponse } from 'next/server';
import { getEnv } from '../../../../../server/env';
import { sendWhatsAppMessage } from '../../../../../server/gateways/whatsapp';
import { processPendingNotifications } from '../../../../../server/lib/notification-queue';
import { getPgSql } from '../../../../../server/store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const sql = getPgSql();
  if (!sql) return NextResponse.json({ items: [], driver: 'local' });

  try {
    const res = await sql.query(
      `select id, channel, target_phone, template_key, status, retry_count, last_error, next_retry_at, sent_at, created_at
       from notification_queue
       order by created_at desc
       limit 50`,
    );
    const items = Array.isArray(res) ? res : (res as { rows?: unknown[] })?.rows ?? [];
    return NextResponse.json({ items, driver: 'postgres' }, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { items: [], error: err instanceof Error ? err.message : 'Tabel notification_queue belum siap.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const sql = getPgSql();
  const env = getEnv();
  if (!sql || !env.waConfigured) {
    return NextResponse.json({
      ok: true,
      processed: 0,
      skipped: !sql ? 'Database belum terhubung.' : 'Gateway WhatsApp belum dikonfigurasi.',
    });
  }
  const summary = await processPendingNotifications(sql, async (item) => {
    const text =
      typeof item.payload_json?.message === 'string' && item.payload_json.message.trim()
        ? item.payload_json.message
        : `[in.torma] Notifikasi ${item.template_key}`;
    const res = await sendWhatsAppMessage(item.target_phone, text);
    return res.ok ? { ok: true } : { ok: false, error: res.error ?? 'WA send failed' };
  });
  return NextResponse.json({ ok: true, ...summary });
}
