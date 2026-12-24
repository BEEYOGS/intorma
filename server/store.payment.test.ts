import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INITIAL_SERVICES } from '../src/lib/catalog-data';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-payment-store-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';

const { storeRepo } = await import('./store');

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

test('Midtrans settlement accepts only the matching pending charge and is idempotent', async () => {
  const service = INITIAL_SERVICES.find((candidate) => candidate.id === 'logo');
  assert.ok(service);
  const order = await storeRepo.createOrder({
    service,
    name: 'Uji Idempotensi',
    wa: '6281234567890',
    brief: 'Pesanan test untuk menguji penyelesaian pembayaran.',
    fileLink: '',
    qty: null,
    widthCm: null,
    heightCm: null,
    unitRate: null,
    subtotal: 250_000,
    discountAmount: 0,
    promoCode: '',
    total: 250_000,
    deadlineAt: null,
    snapshot: null,
  });
  const transactionId = `${order.code}-PTEST1234`;
  await storeRepo.saveMidtransCharge(order.id, {
    order_code: order.code,
    provider: 'midtrans',
    method: 'qris',
    amount: 250_000,
    status: 'pending',
    order_id_used: transactionId,
    expires_at: new Date(Date.now() + 60 * 60_000).toISOString(),
    qr_string: 'test-qr',
  });

  assert.equal(await storeRepo.settleMidtransOrder(order.code, `${order.code}-POTHER`), null);
  const first = await storeRepo.settleMidtransOrder(order.code, transactionId);
  assert.equal(first?.newlySettled, true);
  assert.equal(first?.order.paid, true);
  assert.equal(first?.order.payment_status, 'approved');

  const replay = await storeRepo.settleMidtransOrder(order.code, transactionId);
  assert.equal(replay?.newlySettled, false);
  assert.equal(replay?.order.paid, true);
  assert.equal(replay?.order.payment_status, 'approved');
});
