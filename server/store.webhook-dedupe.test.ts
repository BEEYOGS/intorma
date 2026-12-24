/**
 * Penanda dedupe event webhook di level store (fallback JSON lokal).
 * Event yang sama tidak boleh tercatat dua kali; provider berbeda tidak
 * saling menimpa walau event_key-nya sama.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-webhook-store-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';

const { storeRepo } = await import('./store');

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

const KEY_A = 'midtrans:int-011226001:int-011226001-pabc12345|200|150000.00';
const KEY_B = 'midtrans:int-011226001:int-011226001-pabc12345|201|150000.00';

test('recordWebhookEvent mencatat sekali dan findWebhookEvent mengembalikan metadata', async () => {
  assert.equal(await storeRepo.findWebhookEvent('midtrans', KEY_A), null);

  const first = await storeRepo.recordWebhookEvent({
    provider: 'midtrans',
    eventKey: KEY_A,
    orderCode: 'INT-011226001',
    orderIdUsed: 'INT-011226001-PABC12345',
    statusCode: '200',
    transactionStatus: 'settlement',
  });
  assert.equal(first, true);

  const replay = await storeRepo.recordWebhookEvent({
    provider: 'midtrans',
    eventKey: KEY_A,
    orderCode: 'INT-011226001',
    orderIdUsed: 'INT-011226001-PABC12345',
    statusCode: '200',
    transactionStatus: 'settlement',
  });
  assert.equal(replay, false, 'event yang sama tidak boleh tercatat dua kali');

  const found = await storeRepo.findWebhookEvent('midtrans', KEY_A);
  assert.ok(found);
  assert.equal(found!.provider, 'midtrans');
  assert.equal(found!.event_key, KEY_A);
  assert.equal(found!.order_code, 'INT-011226001');
  assert.equal(found!.order_id_used, 'INT-011226001-PABC12345');
  assert.equal(found!.status_code, '200');
  assert.equal(found!.transaction_status, 'settlement');
  assert.ok(Number.isFinite(Date.parse(found!.received_at)));
});

test('event_key berbeda pada order yang sama tercatat terpisah', async () => {
  assert.equal(await storeRepo.recordWebhookEvent({
    provider: 'midtrans',
    eventKey: KEY_B,
    orderCode: 'INT-011226001',
    orderIdUsed: 'INT-011226001-PABC12345',
    statusCode: '201',
    transactionStatus: 'pending',
  }), true);
  const pending = await storeRepo.findWebhookEvent('midtrans', KEY_B);
  assert.equal(pending?.transaction_status, 'pending');
  const settled = await storeRepo.findWebhookEvent('midtrans', KEY_A);
  assert.equal(settled?.transaction_status, 'settlement');
});

test('provider berbeda dengan event_key sama tidak saling dianggap replay', async () => {
  assert.equal(await storeRepo.findWebhookEvent('wa', KEY_A), null);
  assert.equal(await storeRepo.recordWebhookEvent({
    provider: 'wa',
    eventKey: KEY_A,
    orderCode: 'INT-011226001',
    transactionStatus: 'delivered',
  }), true);
  assert.equal((await storeRepo.findWebhookEvent('wa', KEY_A))?.transaction_status, 'delivered');
  assert.equal((await storeRepo.findWebhookEvent('midtrans', KEY_A))?.transaction_status, 'settlement');
});

test('input tidak lengkap ditolak tanpa mencatat', async () => {
  assert.equal(await storeRepo.recordWebhookEvent({
    provider: 'midtrans',
    eventKey: '',
    orderCode: 'INT-011226001',
  }), false);
  assert.equal(await storeRepo.recordWebhookEvent({
    provider: '',
    eventKey: KEY_B,
    orderCode: 'INT-011226001',
  }), false);
  assert.equal(await storeRepo.recordWebhookEvent({
    provider: 'midtrans',
    eventKey: KEY_B,
    orderCode: '',
  }), false);
  assert.equal(await storeRepo.findWebhookEvent('midtrans', ''), null);
  assert.equal(await storeRepo.findWebhookEvent('', KEY_B), null);
});
