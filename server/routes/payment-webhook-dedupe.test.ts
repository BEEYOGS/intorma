/**
 * Uji integrasi HTTP dedupe event webhook Midtrans (`POST /api/payment/webhook`).
 *
 * Store memakai fallback JSON lokal sementara; fetch ke API Midtrans ditiru
 * agar jumlah pemanggilan status bisa dihitung. Yang dibuktikan:
 * - replay event sah tidak memanggil status Midtrans lagi dan tidak menambah audit,
 * - notifikasi status berbeda pada order yang sama tetap diproses,
 * - kegagalan verifikasi status (503) tidak mengunci event untuk retry.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { INITIAL_SERVICES } from '../../src/lib/catalog-data';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-webhook-route-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-webhook-dedupe-test';
process.env.MIDTRANS_IS_PRODUCTION = '0';
process.env.MIDTRANS_SIGNATURE_SECRET_KEY = '';

const { createApiApp } = await import('../app');
const { storeRepo } = await import('../store');

interface MidtransFixture {
  transactionStatus: string;
  fraudStatus?: string;
  grossAmount: string;
}

let fixture: MidtransFixture | null = null;
let statusCalls = 0;
let failNextStatusCalls = 0;

const originalFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith('https://api.sandbox.midtrans.com/') && /\/status$/.test(url)) {
    statusCalls += 1;
    if (failNextStatusCalls > 0) {
      failNextStatusCalls -= 1;
      return new Response('gateway down', { status: 502 });
    }
    if (!fixture) return new Response('not found', { status: 404 });
    return new Response(
      JSON.stringify({
        transaction_status: fixture.transactionStatus,
        fraud_status: fixture.fraudStatus,
        gross_amount: fixture.grossAmount,
        transaction_id: 'tx-webhook-test',
        payment_type: 'qris',
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }
  return originalFetch(input as RequestInfo, init);
}) as typeof fetch;

const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  globalThis.fetch = originalFetch;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

const SERVER_KEY = process.env.MIDTRANS_SERVER_KEY!;
const service = INITIAL_SERVICES.find((s) => s.id === 'logo')!;
let orderSeq = 0;

function sign(orderId: string, statusCode: string, grossAmount: string): string {
  return crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${SERVER_KEY}`)
    .digest('hex');
}

function webhookBody(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  transactionStatus: string,
) {
  return {
    order_id: orderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: sign(orderId, statusCode, grossAmount),
    transaction_status: transactionStatus,
  };
}

async function postWebhook(body: Record<string, unknown>) {
  const response = await originalFetch(`${baseUrl}/api/payment/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: response.status, body: json };
}

async function createPendingOrder(label: string, amount: number) {
  orderSeq += 1;
  const order = await storeRepo.createOrder({
    service,
    name: `Webhook ${label}`,
    wa: `08123456${String(7000 + orderSeq).padStart(4, '0')}`,
    brief: 'Pesanan uji dedupe webhook Midtrans.',
    fileLink: '',
    qty: null,
    widthCm: null,
    heightCm: null,
    unitRate: null,
    subtotal: null,
    discountAmount: 0,
    promoCode: '',
    total: amount,
    deadlineAt: null,
    snapshot: null,
  });
  const orderId = `${order.code}-P${String(orderSeq).padStart(8, '0')}`;
  await storeRepo.saveMidtransCharge(order.id, {
    order_code: order.code,
    provider: 'midtrans',
    method: 'qris',
    amount,
    status: 'pending',
    order_id_used: orderId,
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    qr_string: 'qr-webhook-dedupe-test',
  });
  return { order, orderId };
}

async function settledAuditCount(orderCode: string): Promise<number> {
  const audits = await storeRepo.getAudits(200);
  return audits.filter((row) => row.action === 'WEBHOOK_SETTLED' && row.target === orderCode).length;
}

test('replay event settlement yang sah tidak memanggil status Midtrans lagi dan tidak menggandakan audit', async () => {
  const amount = 150_000;
  const gross = '150000.00';
  const { order, orderId } = await createPendingOrder('Replay', amount);
  fixture = { transactionStatus: 'settlement', fraudStatus: 'accept', grossAmount: gross };
  statusCalls = 0;

  const body = webhookBody(orderId, '200', gross, 'settlement');
  const first = await postWebhook(body);
  assert.equal(first.status, 200);
  assert.equal(first.body?.ok, true);
  assert.equal(first.body?.code, order.code);
  assert.equal(first.body?.transactionStatus, 'settlement');
  assert.equal(first.body?.deduped, undefined);
  assert.equal(statusCalls, 1);
  assert.equal(await settledAuditCount(order.code), 1);
  const paid = await storeRepo.getOrderByCode(order.code);
  assert.equal(paid?.paid, true);
  assert.equal(paid?.payment_status, 'approved');

  const replay = await postWebhook(body);
  assert.equal(replay.status, 200);
  assert.equal(replay.body?.ok, true);
  assert.equal(replay.body?.code, order.code);
  assert.equal(replay.body?.transactionStatus, 'settlement');
  assert.equal(replay.body?.deduped, true);
  assert.equal(statusCalls, 1, 'replay tidak boleh memanggil getMidtransStatus lagi');
  assert.equal(await settledAuditCount(order.code), 1, 'replay tidak boleh menambah audit');
  const stillPaid = await storeRepo.getOrderByCode(order.code);
  assert.equal(stillPaid?.paid, true);
  assert.equal(stillPaid?.payment_status, 'approved');
});

test('status pending lalu settlement untuk order yang sama tetap diproses terpisah', async () => {
  const amount = 200_000;
  const gross = '200000.00';
  const { order, orderId } = await createPendingOrder('Progresif', amount);
  statusCalls = 0;

  fixture = { transactionStatus: 'pending', grossAmount: gross };
  const pendingBody = webhookBody(orderId, '201', gross, 'pending');
  const pending = await postWebhook(pendingBody);
  assert.equal(pending.status, 200);
  assert.equal(pending.body?.transactionStatus, 'pending');
  assert.equal(pending.body?.deduped, undefined);
  assert.equal(statusCalls, 1);
  assert.equal(await settledAuditCount(order.code), 0);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, false);

  fixture = { transactionStatus: 'settlement', fraudStatus: 'accept', grossAmount: gross };
  const settledBody = webhookBody(orderId, '200', gross, 'settlement');
  const settled = await postWebhook(settledBody);
  assert.equal(settled.status, 200);
  assert.equal(settled.body?.transactionStatus, 'settlement');
  assert.equal(settled.body?.deduped, undefined, 'status_code berbeda bukan replay');
  assert.equal(statusCalls, 2);
  assert.equal(await settledAuditCount(order.code), 1);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, true);

  const replaySettled = await postWebhook(settledBody);
  assert.equal(replaySettled.body?.deduped, true);
  assert.equal(statusCalls, 2);
  assert.equal(await settledAuditCount(order.code), 1);

  const replayPending = await postWebhook(pendingBody);
  assert.equal(replayPending.status, 200);
  assert.equal(replayPending.body?.deduped, true);
  assert.equal(replayPending.body?.transactionStatus, 'pending');
  assert.equal(statusCalls, 2);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, true);
});

test('capture fraud challenge tidak mengunci event sehingga capture accept tetap menyelesaikan pembayaran', async () => {
  const amount = 175_000;
  const gross = '175000.00';
  const { order, orderId } = await createPendingOrder('Challenge', amount);
  statusCalls = 0;

  // Kedua notifikasi memakai status_code & gross_amount sama (tanda tangan sama).
  const body = webhookBody(orderId, '200', gross, 'capture');
  fixture = { transactionStatus: 'capture', fraudStatus: 'challenge', grossAmount: gross };
  const challenged = await postWebhook(body);
  assert.equal(challenged.status, 200);
  assert.equal(challenged.body?.ok, true);
  assert.equal(challenged.body?.transactionStatus, 'capture');
  assert.equal(statusCalls, 1);
  assert.equal(await settledAuditCount(order.code), 0);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, false);

  fixture = { transactionStatus: 'capture', fraudStatus: 'accept', grossAmount: gross };
  const accepted = await postWebhook(body);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body?.ok, true);
  assert.equal(accepted.body?.deduped, undefined, 'challenge belum final, tidak boleh dianggap replay');
  assert.equal(statusCalls, 2);
  assert.equal(await settledAuditCount(order.code), 1);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, true);

  const replay = await postWebhook(body);
  assert.equal(replay.body?.deduped, true);
  assert.equal(statusCalls, 2);
  assert.equal(await settledAuditCount(order.code), 1);
});

test('settled dengan invoice tidak cocok tidak mengunci event sehingga retry yang cocok tetap settle', async () => {
  const amount = 185_000;
  const gross = '185000.00';
  const { order, orderId } = await createPendingOrder('Mismatch', amount);
  statusCalls = 0;

  const body = webhookBody(orderId, '200', gross, 'settlement');
  fixture = { transactionStatus: 'settlement', fraudStatus: 'accept', grossAmount: '184999.00' };
  const mismatch = await postWebhook(body);
  assert.equal(mismatch.status, 200);
  assert.equal(mismatch.body?.ok, true);
  assert.equal(mismatch.body?.transactionStatus, 'settlement');
  assert.equal(statusCalls, 1);
  assert.equal(await settledAuditCount(order.code), 0);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, false);

  fixture = { transactionStatus: 'settlement', fraudStatus: 'accept', grossAmount: gross };
  const retry = await postWebhook(body);
  assert.equal(retry.status, 200);
  assert.equal(retry.body?.deduped, undefined, 'mismatch tidak boleh mengunci event');
  assert.equal(statusCalls, 2);
  assert.equal(await settledAuditCount(order.code), 1);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, true);
});

test('kegagalan verifikasi status (503) tidak mengunci event sehingga retry settlement tetap diproses', async () => {
  const amount = 180_000;
  const gross = '180000.00';
  const { order, orderId } = await createPendingOrder('Retry', amount);
  fixture = { transactionStatus: 'settlement', fraudStatus: 'accept', grossAmount: gross };
  statusCalls = 0;
  failNextStatusCalls = 1;

  const body = webhookBody(orderId, '200', gross, 'settlement');
  const failed = await postWebhook(body);
  assert.equal(failed.status, 503);
  assert.equal(failed.body?.ok, false);
  assert.equal(statusCalls, 1);
  assert.equal(await settledAuditCount(order.code), 0);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, false);

  const retry = await postWebhook(body);
  assert.equal(retry.status, 200);
  assert.equal(retry.body?.ok, true);
  assert.equal(retry.body?.transactionStatus, 'settlement');
  assert.equal(retry.body?.deduped, undefined, 'event gagal tidak boleh tercatat sebagai selesai');
  assert.equal(statusCalls, 2);
  assert.equal(await settledAuditCount(order.code), 1);
  assert.equal((await storeRepo.getOrderByCode(order.code))?.paid, true);

  const replay = await postWebhook(body);
  assert.equal(replay.body?.deduped, true);
  assert.equal(statusCalls, 2);
  assert.equal(await settledAuditCount(order.code), 1);
});
