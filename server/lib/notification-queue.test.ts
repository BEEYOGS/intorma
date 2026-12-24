import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { enqueueNotification, processPendingNotifications } from './notification-queue';

const migrationSql = readFileSync(
  path.join(process.cwd(), 'db', 'migrations', '0017-notification-queue.sql'),
  'utf8',
);

test('enqueueNotification idempoten dan tidak melempar saat gagal', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(migrationSql);
    const first = await enqueueNotification(db, {
      id: 'nq_test_001',
      targetPhone: '6281234567890',
      templateKey: 'order_created',
      payload: { code: 'INT-001' },
    });
    assert.equal(first.queued, true);
    assert.equal(first.id, 'nq_test_001');

    // Idempoten untuk id sama
    const second = await enqueueNotification(db, {
      id: 'nq_test_001',
      targetPhone: '6281234567890',
      templateKey: 'order_created',
    });
    assert.equal(second.queued, true);

    const count = await db.query<{ c: number }>('select count(*)::int as c from notification_queue');
    assert.equal(count.rows[0].c, 1);

    // Gagal diam-diam bila DB error agar alur simpan order tidak terganggu
    const broken = await enqueueNotification(
      { query: async () => { throw new Error('db down'); } },
      { targetPhone: '6281234567890', templateKey: 'order_created' },
    );
    assert.equal(broken.queued, false);
  } finally {
    await db.close();
  }
});

test('processPendingNotifications memproses SENT, retry PENDING, dan terminal FAILED', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(migrationSql);
    const baseTime = Date.parse('2026-12-24T04:00:00.000Z');

    await enqueueNotification(db, {
      id: 'nq_ok',
      targetPhone: '6281111111111',
      templateKey: 'order_paid',
      nextRetryAt: new Date(baseTime - 1000),
    });
    await enqueueNotification(db, {
      id: 'nq_retry',
      targetPhone: '6282222222222',
      templateKey: 'order_ready',
      nextRetryAt: new Date(baseTime - 1000),
    });
    await enqueueNotification(db, {
      id: 'nq_fail',
      targetPhone: '6283333333333',
      templateKey: 'order_acc',
      nextRetryAt: new Date(baseTime - 1000),
    });
    await db.query(`update notification_queue set retry_count = 4 where id = 'nq_fail'`);

    const summary = await processPendingNotifications(
      db,
      async (row) => {
        if (row.id === 'nq_ok') return { ok: true };
        return { ok: false, error: 'gateway timeout' };
      },
      { now: baseTime, maxRetries: 5 },
    );

    assert.deepEqual(summary, { processed: 3, sent: 1, retried: 1, failed: 1 });

    const rows = await db.query<{
      id: string;
      status: string;
      retry_count: number;
      last_error: string | null;
      sent_at: string | null;
    }>('select id, status, retry_count, last_error, sent_at from notification_queue order by id');

    const byId = Object.fromEntries(rows.rows.map((r) => [r.id, r]));
    assert.equal(byId.nq_ok.status, 'SENT');
    assert.ok(byId.nq_ok.sent_at);

    assert.equal(byId.nq_retry.status, 'PENDING');
    assert.equal(byId.nq_retry.retry_count, 1);
    assert.equal(byId.nq_retry.last_error, 'gateway timeout');

    assert.equal(byId.nq_fail.status, 'FAILED');
    assert.equal(byId.nq_fail.retry_count, 5);
    assert.equal(byId.nq_fail.last_error, 'gateway timeout');
  } finally {
    await db.close();
  }
});
