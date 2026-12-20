import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOrderRequestSchema,
  driveUploadFinalizeRequestSchema,
  driveUploadInitRequestSchema,
  midtransWebhookRequestSchema,
  paymentChargeRequestSchema,
} from '../lib/request-schemas';

const validOrder = {
  serviceId: 'spanduk-flexi',
  name: 'Uji Schema',
  wa: '081234567890',
  brief: 'Cetak spanduk ukuran 300 x 200 cm',
  selected: { bahan: ['korea440'] },
  widthCm: '300',
  heightCm: '200',
  designAck: true,
};

test('order request schema menerima tautan unggahan studio yang relatif', () => {
  // Regresi: unggahan Google Drive menghasilkan `/api/upload/<kode>?t=...`.
  // Sebelum diperbaiki, tautan itu DITOLAK sebagai "bukan URL http(s)",
  // sehingga berkas hasil unggah tidak pernah bisa dipakai memesan.
  for (const link of [
    '/api/upload/userahs123',
    '/api/upload/userahs123?t=abc123def456abc123def456abc123de',
  ]) {
    const parsed = createOrderRequestSchema.safeParse({ ...validOrder, fileLink: link });
    assert.equal(parsed.success, true, `tautan unggahan harus diterima: ${link}`);
  }
});

test('tautan unggahan palsu dan protokol berbahaya tetap ditolak', () => {
  for (const bad of [
    '/api/upload/',
    '/api/admin/orders',
    'javascript:alert(1)',
    'file:///etc/passwd',
    '/api/upload/../../etc',
  ]) {
    const parsed = createOrderRequestSchema.safeParse({ ...validOrder, fileLink: bad });
    assert.equal(parsed.success, false, `harus ditolak: ${bad}`);
  }
});

test('order request schema accepts a valid quote request and defaults optional fields', () => {
  const parsed = createOrderRequestSchema.safeParse(validOrder);
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.equal(parsed.data.fileLink, '');
  assert.equal(parsed.data.promoCode, '');
});

test('order request schema rejects malformed URLs, oversized brief, and stale deadline', () => {
  assert.equal(createOrderRequestSchema.safeParse({ ...validOrder, fileLink: 'javascript:alert(1)' }).success, false);
  assert.equal(createOrderRequestSchema.safeParse({ ...validOrder, brief: 'x'.repeat(10_001) }).success, false);
  assert.equal(createOrderRequestSchema.safeParse({ ...validOrder, deadlineAt: '2000-01-01T00:00:00Z' }).success, false);
});

test('payment charge schema only accepts supported methods', () => {
  assert.deepEqual(paymentChargeRequestSchema.parse({ code: 'INT-010126001' }), {
    code: 'INT-010126001',
    method: 'qris',
  });
  assert.equal(paymentChargeRequestSchema.safeParse({ code: 'INT-010126001', method: 'cash' }).success, false);
});

test('Midtrans webhook schema validates signed payload field shapes', () => {
  assert.equal(midtransWebhookRequestSchema.safeParse({
    order_id: 'INT-010126001-P12345678',
    status_code: '200',
    gross_amount: '10000.00',
    signature_key: 'a'.repeat(128),
    transaction_status: 'settlement',
  }).success, true);
  assert.equal(midtransWebhookRequestSchema.safeParse({
    order_id: 'INT-010126001-P12345678',
    status_code: '200 OK',
    gross_amount: '-1',
    signature_key: 'bad',
  }).success, false);
});

test('Drive upload schemas enforce size and opaque file ID boundaries', () => {
  assert.equal(driveUploadInitRequestSchema.safeParse({ fileName: 'file.pdf', fileSize: 1024 }).success, true);

  const tooBig = driveUploadInitRequestSchema.safeParse({ fileName: 'file.pdf', fileSize: 200 * 1024 * 1024 + 1 });
  assert.equal(tooBig.success, false);
  if (!tooBig.success) {
    assert.match(tooBig.error.issues[0]?.message ?? '', /maks 200 MB/i);
  }

  const badName = driveUploadInitRequestSchema.safeParse({ fileName: '', fileSize: 1024 });
  assert.equal(badName.success, false);
  if (!badName.success) {
    assert.match(badName.error.issues[0]?.message ?? '', /nama file wajib/i);
  }

  const badSize = driveUploadInitRequestSchema.safeParse({ fileName: 'a.pdf', fileSize: -1 });
  assert.equal(badSize.success, false);
  if (!badSize.success) {
    assert.match(badSize.error.issues[0]?.message ?? '', /ukuran file tidak valid/i);
  }

  assert.equal(driveUploadFinalizeRequestSchema.safeParse({ driveFileId: 'valid_drive-id_123' }).success, true);
  assert.equal(driveUploadFinalizeRequestSchema.safeParse({ driveFileId: '../private' }).success, false);
});
