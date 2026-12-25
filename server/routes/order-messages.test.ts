/**
 * Uji integrasi lampiran pesan percakapan pesanan (`/api/orders/:code/messages`).
 * Fokus: kepemilikan berkas, pesan lampiran-saja, URL bertanda tangan, dan hak admin.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-order-messages-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'order-messages-password';
process.env.ADMIN_SECRET = 'order-messages-secret-0123456789abcdef';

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

interface OrderMessageAttachmentBody {
  code: string;
  name: string;
  mime: string;
  size: number;
  url: string;
}

interface ApiBody {
  error?: string;
  order?: { code: string };
  message?: {
    id: string;
    sender: string;
    body: string;
    attachment?: OrderMessageAttachmentBody | null;
  };
  messages?: Array<{
    id: string;
    sender: string;
    body: string;
    attachment?: OrderMessageAttachmentBody | null;
  }>;
  unread?: { customer: number; studio: number };
  token?: string;
}

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await response.text();
  const body: ApiBody = text ? (JSON.parse(text) as ApiBody) : {};
  return { status: response.status, body };
}

async function createOrder(name: string, wa: string): Promise<string> {
  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name,
      wa,
      brief: `Spanduk uji lampiran percakapan untuk ${name}, ukuran 300x200 bahan korea 440.`,
      widthCm: 300,
      heightCm: 200,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(created.status, 201);
  assert.ok(created.body.order?.code);
  return created.body.order.code;
}

test('lampiran pesan pesanan: kepemilikan, pesan lampiran-saja, dan URL bertanda tangan', async () => {
  const waA = '081200000021';
  const waB = '081200000022';
  const orderA = await createOrder('Pelanggan Lampiran Pesanan', waA);
  const orderB = await createOrder('Pelanggan Lain Pesanan', waB);

  const { storeRepo } = await import('../store');
  await storeRepo.recordUpload({
    code: 'uORDOWN01',
    file_name: 'brief-pesanan.pdf',
    mime: 'application/pdf',
    size: 4096,
    drive_file_id: null,
    drive_web_link: null,
    owner_wa: '6281200000021',
    claimable_until: null,
  });
  await storeRepo.recordUpload({
    code: 'uORDFOR01',
    file_name: 'bukan-milik.pdf',
    mime: 'application/pdf',
    size: 1024,
    drive_file_id: null,
    drive_web_link: null,
    owner_wa: '6281200000022',
    claimable_until: null,
  });

  const send = (code: string, payload: Record<string, unknown>, headers: Record<string, string> = { 'x-customer-wa': waA }) =>
    call(`/api/orders/${code}/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

  // Kode lampiran formatnya tidak sah.
  const badCode = await send(orderA, { body: 'lihat ini', attachmentCode: '!! bukan kode !!' });
  assert.equal(badCode.status, 400);

  // Berkas tidak ada.
  const missing = await send(orderA, { body: 'lihat ini', attachmentCode: 'uMISSING' });
  assert.equal(missing.status, 404);

  // Berkas milik pelanggan lain: ditolak meski pemilik pesanan.
  const stolen = await send(orderA, { body: 'lihat ini', attachmentCode: 'uORDFOR01' });
  assert.equal(stolen.status, 403);
  assert.ok((stolen.body.error ?? '').includes('milik'));

  // Pelanggan lain tidak bisa mengirim lampiran ke pesanan orang lain.
  const otherOrder = await send(orderB, { body: 'lihat ini', attachmentCode: 'uORDFOR01' }, { 'x-customer-wa': waA });
  assert.equal(otherOrder.status, 404);

  // Berkas milik sendiri + body kosong: pesan lampiran-saja harus diterima.
  const sent = await send(orderA, { body: ' ', attachmentCode: 'uORDOWN01' });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.message?.attachment?.code, 'uORDOWN01');
  assert.equal(sent.body.message?.attachment?.name, 'brief-pesanan.pdf');
  assert.equal(sent.body.message?.attachment?.size, 4096);
  assert.match(
    sent.body.message?.attachment?.url ?? '',
    /^\/api\/upload\/uORDOWN01\?t=[0-9a-f]{32}$/,
    'URL lampiran harus bertanda tangan HMAC',
  );

  // Tanpa lampiran, body kosong tetap ditolak (regresi validasi lama).
  const emptyNoAttachment = await send(orderA, { body: ' ' });
  assert.equal(emptyNoAttachment.status, 400);

  // Dengan lampiran, teks yang melebihi batas tetap ditolak (tidak dipotong diam-diam).
  const tooLong = await send(orderA, { body: 'x'.repeat(2001), attachmentCode: 'uORDOWN01' });
  assert.equal(tooLong.status, 400);
  assert.ok((tooLong.body.error ?? '').includes('maksimal'));

  // Riwayat pesan memuat lampiran dengan URL bertanda tangan.
  const history = await call(`/api/orders/${orderA}/messages`, {
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(history.status, 200);
  const withAttachment = history.body.messages?.find((m) => m.attachment);
  assert.equal(withAttachment?.attachment?.code, 'uORDOWN01');
  assert.match(withAttachment?.attachment?.url ?? '', /^\/api\/upload\/uORDOWN01\?t=[0-9a-f]{32}$/);

  // Pelanggan lain tidak boleh membaca percakapan pesanan ini.
  const stolenHistory = await call(`/api/orders/${orderA}/messages`, {
    headers: { 'x-customer-wa': waB },
  });
  assert.equal(stolenHistory.status, 404);

  // Tautan bertanda tangan diterima; tanpa tanda tangan 403. Drive tidak
  // dikonfigurasi di lingkungan uji, jadi berhenti di 503 (bukan 404/502).
  const signed = await fetch(`${baseUrl}${sent.body.message?.attachment?.url}`);
  assert.equal(signed.status, 503);
  const unsigned = await fetch(`${baseUrl}/api/upload/uORDOWN01`);
  assert.equal(unsigned.status, 403);

  // Admin (studio) boleh melampirkan berkas milik pelanggan pada pesanan itu.
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'order-messages-password' }),
  });
  assert.equal(login.status, 200);
  const adminAttach = await send(
    orderA,
    { body: 'Brief sudah kami terima.', attachmentCode: 'uORDOWN01' },
    { authorization: `Bearer ${login.body.token}` },
  );
  assert.equal(adminAttach.status, 201);
  assert.equal(adminAttach.body.message?.sender, 'studio');
  assert.equal(adminAttach.body.message?.attachment?.code, 'uORDOWN01');
});
