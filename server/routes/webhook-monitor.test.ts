/**
 * Verifikasi Batch 10–11:
 * - Blood WASM exponential backoff retry schedule
 * - Admin webhook event audit log API (`GET /api/admin/webhooks/events`)
 * - PostHog PII sanitizer & Cloudinary non-destructive preview URL builder
 */
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-wh-mon-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'wh-mon-test-password';
process.env.ADMIN_SECRET = 'wh-mon-test-secret-0123456789abcdef';

const { bloodWebhookBackoffSec } = await import('../lib/blood-wasm');
const { sanitizePostHogProperties, buildCloudinaryPreviewUrl } = await import(
  '../gateways/media-analytics'
);
const { storeRepo } = await import('../store');
const { createApiApp } = await import('../app');

const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

test('blood-wasm backoff schedule eksponensial dan terbatas maks 300s', async () => {
  const results = await Promise.all([1, 2, 3, 4, 5, 6, 7, 15].map((n) => bloodWebhookBackoffSec(n)));
  assert.ok(results.every((r) => r.engine === 'blood-wasm'));
  assert.deepEqual(
    results.map((r) => r.seconds),
    [5, 10, 20, 40, 80, 160, 300, 300],
  );
});

test('PostHog sanitizer menghapus PII dan Cloudinary preview tidak mengizinkan path traversal', () => {
  const clean = sanitizePostHogProperties({
    event_stage: 'checkout_start',
    amount: 150000,
    is_express: true,
    customerEmail: 'a@b.com',
    customer_wa: '081234567890',
    apiToken: 'secret',
    address: 'Jl. Rahasia',
  });
  assert.deepEqual(clean, {
    event_stage: 'checkout_start',
    amount: 150000,
    is_express: true,
  });

  process.env.CLOUDINARY_CLOUD_NAME = 'intorma-demo';
  assert.equal(
    buildCloudinaryPreviewUrl('orders/INT-01/art.png', { width: 480, quality: 'good' }),
    'https://res.cloudinary.com/intorma-demo/image/upload/f_auto,q_auto:good,w_480,c_limit/orders/INT-01/art.png',
  );
  assert.equal(buildCloudinaryPreviewUrl('../secret.png'), null);
  delete process.env.CLOUDINARY_CLOUD_NAME;
});

test('GET /api/admin/webhooks/events menegakkan auth dan mengembalikan audit nyata', async () => {
  const anon = await fetch(`${baseUrl}/api/admin/webhooks/events`);
  assert.equal(anon.status, 401);

  await storeRepo.recordWebhookEvent({
    provider: 'midtrans',
    eventKey: 'evt-test-1',
    orderCode: 'INT-011226001',
    statusCode: '200',
    transactionStatus: 'settlement',
  });

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wh-mon-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };

  const res = await fetch(`${baseUrl}/api/admin/webhooks/events?limit=10`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const json = (await res.json()) as {
    total: number;
    backoffEngine: string;
    retryBackoffScheduleSec: number[];
    lastReceivedByProvider: Record<string, string>;
    events: Array<{ provider: string; order_code: string; event_key: string }>;
  };
  assert.equal(json.backoffEngine, 'blood-wasm');
  assert.deepEqual(json.retryBackoffScheduleSec, [5, 10, 20, 40, 80, 160, 300]);
  assert.equal(json.total, 1);
  assert.equal(json.events[0].order_code, 'INT-011226001');
  assert.ok(json.lastReceivedByProvider.midtrans);
});
