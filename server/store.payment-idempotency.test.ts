/**
 * Idempotensi settlement Midtrans di level store:
 * webhook/polling ganda tidak boleh mencatat pembayaran dua kali.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INITIAL_SERVICES } from '../src/lib/catalog-data';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-store-pay-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';

const { storeRepo } = await import('./store');

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

const service = INITIAL_SERVICES.find((s) => s.id === 'logo')!;

test('settleMidtransOrder idempoten: webhook ulang tidak menggandakan settlement', async () => {
  const order = await storeRepo.createOrder({
    service,
    name: 'Idempoten Test',
    wa: '081234567897',
    brief: 'Uji idempotensi settlement.',
    fileLink: '',
    qty: null,
    widthCm: null,
    heightCm: null,
    unitRate: null,
    subtotal: null,
    discountAmount: 0,
    promoCode: '',
    total: 150000,
    deadlineAt: null,
    snapshot: null,
  });

  await storeRepo.saveMidtransCharge(order.id, {
    order_code: order.code,
    provider: 'midtrans',
    method: 'qris',
    amount: 150000,
    status: 'pending',
    order_id_used: `${order.code}-PTEST1`,
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
    qr_string: 'qr-test-string',
    va_number: undefined,
    bank: undefined,
  });

  const first = await storeRepo.settleMidtransOrder(order.code, `${order.code}-PTEST1`);
  assert.ok(first);
  assert.equal(first!.newlySettled, true);
  assert.equal(first!.order.paid, true);
  assert.equal(first!.order.payment_status, 'approved');

  const second = await storeRepo.settleMidtransOrder(order.code, `${order.code}-PTEST1`);
  assert.ok(second);
  assert.equal(second!.newlySettled, false);
  assert.equal(second!.order.paid, true);

  // Status order tetap lunas/terbayar, tidak rusak oleh pemanggilan ulang.
  const fresh = await storeRepo.getOrderByCode(order.code);
  assert.ok(fresh);
  assert.equal(fresh!.paid, true);
  assert.equal(fresh!.payment_status, 'approved');
});

test('settleMidtransOrder menolak nominal/tagihan yang tidak cocok', async () => {
  const order = await storeRepo.createOrder({
    service,
    name: 'Mismatch Test',
    wa: '081234567898',
    brief: 'Uji mismatch settlement.',
    fileLink: '',
    qty: null,
    widthCm: null,
    heightCm: null,
    unitRate: null,
    subtotal: null,
    discountAmount: 0,
    promoCode: '',
    total: 200000,
    deadlineAt: null,
    snapshot: null,
  });

  // Simpan tagihan dengan nominal berbeda dari order.
  await storeRepo.saveMidtransCharge(order.id, {
    order_code: order.code,
    provider: 'midtrans',
    method: 'qris',
    amount: 50000, // mismatch dengan total order 200000
    status: 'pending',
    order_id_used: `${order.code}-PMISMATCH`,
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
    qr_string: 'qr-test-mismatch',
    va_number: undefined,
    bank: undefined,
  });

  const result = await storeRepo.settleMidtransOrder(order.code, `${order.code}-PMISMATCH`);
  // Tidak boleh settle karena amount mismatch.
  assert.equal(result, null);

  const fresh = await storeRepo.getOrderByCode(order.code);
  assert.ok(fresh);
  assert.equal(fresh!.paid, false);
});
