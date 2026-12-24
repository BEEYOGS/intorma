/**
 * Helper server-side untuk antrean notifikasi WhatsApp (`notification_queue`, migrasi 0017).
 *
 * Prinsip keandalan:
 * - Kegagalan gateway WhatsApp (Fonnte/OpenWA) tidak pernah menggagalkan penyimpanan order.
 * - Penjadwalan retry memakai `computeWaRetryDecision` (exponential backoff).
 * - Semua operasi DB bersifat idempoten dan menerima abstraksi `query` minimal agar
 *   mudah dipakai baik di Express/Neon Postgres maupun Route Handler Next.js.
 */
import crypto from 'node:crypto';
import { computeWaRetryDecision, WA_MAX_RETRIES } from '../../src/lib/wa-retry';

export interface NotificationQueueSql {
  query: (text: string, params?: unknown[]) => Promise<unknown>;
}

export interface EnqueueNotificationInput {
  id?: string;
  targetPhone: string;
  templateKey: string;
  payload?: Record<string, unknown>;
  nextRetryAt?: Date;
}

export interface NotificationQueueRow {
  id: string;
  channel: 'WHATSAPP';
  target_phone: string;
  template_key: string;
  payload_json: Record<string, unknown>;
  status: 'PENDING' | 'SENT' | 'FAILED';
  retry_count: number;
  last_error: string | null;
  next_retry_at: string;
}

export type NotificationSender = (
  item: NotificationQueueRow,
) => Promise<{ ok: true } | { ok: false; error: string }>;

function extractRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === 'object' && 'rows' in result && Array.isArray((result as { rows: unknown }).rows)) {
    return (result as { rows: T[] }).rows;
  }
  return [];
}

/**
 * Masukkan notifikasi ke `notification_queue`.
 * Tidak melempar error agar alur penyimpanan pesanan tetap sukses walau DB antrean bermasalah.
 */
export async function enqueueNotification(
  sql: NotificationQueueSql,
  input: EnqueueNotificationInput,
): Promise<{ queued: boolean; id: string }> {
  const id = (input.id ?? `nq_${crypto.randomUUID()}`).slice(0, 120);
  const phone = String(input.targetPhone ?? '').trim();
  const templateKey = String(input.templateKey ?? '').trim().slice(0, 80);
  if (!phone || !templateKey) {
    return { queued: false, id };
  }
  const nextRetryAt = (input.nextRetryAt ?? new Date()).toISOString();
  const payload = JSON.stringify(input.payload ?? {});
  try {
    await sql.query(
      `insert into notification_queue (id, channel, target_phone, template_key, payload_json, status, next_retry_at)
       values ($1, 'WHATSAPP', $2, $3, $4::jsonb, 'PENDING', $5)
       on conflict (id) do nothing`,
      [id, phone, templateKey, payload, nextRetryAt],
    );
    return { queued: true, id };
  } catch {
    return { queued: false, id };
  }
}

/**
 * Proses batch notifikasi `PENDING` yang sudah jatuh tempo (`next_retry_at <= now`).
 */
export async function processPendingNotifications(
  sql: NotificationQueueSql,
  sender: NotificationSender,
  options: { limit?: number; now?: number; maxRetries?: number } = {},
): Promise<{ processed: number; sent: number; retried: number; failed: number }> {
  const limit = Math.max(1, Math.min(100, Math.floor(options.limit ?? 20)));
  const nowMs = options.now ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const maxRetries = options.maxRetries ?? WA_MAX_RETRIES;

  const res = await sql.query(
    `select id, channel, target_phone, template_key, payload_json, status, retry_count, last_error, next_retry_at
     from notification_queue
     where status = 'PENDING' and next_retry_at <= $1
     order by next_retry_at asc
     limit $2`,
    [nowIso, limit],
  );
  const rows = extractRows<NotificationQueueRow>(res);
  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const row of rows) {
    let outcome: { ok: true } | { ok: false; error: string };
    try {
      outcome = await sender(row);
    } catch (err) {
      outcome = { ok: false, error: err instanceof Error ? err.message : 'Gagal mengirim notifikasi.' };
    }

    const decision = computeWaRetryDecision({
      ok: outcome.ok,
      currentRetryCount: Number(row.retry_count ?? 0),
      now: nowMs,
      maxRetries,
    });

    if (decision.status === 'sent') {
      await sql.query(
        `update notification_queue
         set status = 'SENT', sent_at = $2, last_error = null, updated_at = $2
         where id = $1`,
        [row.id, nowIso],
      );
      sent += 1;
    } else if (decision.status === 'failed') {
      await sql.query(
        `update notification_queue
         set status = 'FAILED', retry_count = $2, last_error = $3, updated_at = $4
         where id = $1`,
        [row.id, decision.retryCount, outcome.ok ? null : outcome.error.slice(0, 500), nowIso],
      );
      failed += 1;
    } else {
      await sql.query(
        `update notification_queue
         set status = 'PENDING', retry_count = $2, last_error = $3, next_retry_at = $4, updated_at = $5
         where id = $1`,
        [
          row.id,
          decision.retryCount,
          outcome.ok ? null : outcome.error.slice(0, 500),
          decision.nextRetryAt ?? nowIso,
          nowIso,
        ],
      );
      retried += 1;
    }
  }

  return { processed: rows.length, sent, retried, failed };
}
