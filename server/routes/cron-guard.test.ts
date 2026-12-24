/**
 * Penjaga `/api/cron/reminders`.
 *
 * Endpoint ini mengirim WhatsApp ke banyak pelanggan sekaligus dan menguras
 * antrean push yang tertahan jam tenang. Sebelum tes ini tidak ada satu pun
 * tes yang menyentuhnya, padahal auth-nya adalah satu-satunya pagar.
 *
 * Temuan yang dikunci di sini: penjadwal Vercel **tidak** mengirim header
 * `Authorization`, dan header HTTP apa pun (termasuk `x-vercel-cron` dan
 * `x-vercel-id`) dapat dipalsukan klien — dibuktikan di produksi. Karena itu
 * permintaan tanpa rahasia yang benar wajib ditolak, apa pun header yang
 * disertakan. Bila kelak ada yang "memudahkan" auth dengan mempercayai header,
 * tes ini gagal.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-cron-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'cron-guard-password';
process.env.ADMIN_SECRET = 'cron-guard-secret-0123456789abcdef';
process.env.CRON_SECRET = 'cron-guard-cron-secret-0123456789';
// Jangan biarkan jalur lokal ikut menerima; di tes ini kita ingin auth ketat.
process.env.ALLOW_LOCAL_CRON = '';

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

async function cron(headers: Record<string, string> = {}) {
  const res = await fetch(`${baseUrl}/api/cron/reminders`, { headers });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

test('tanpa Authorization ditolak 401', async () => {
  const { status } = await cron();
  assert.equal(status, 401);
});

test('token salah ditolak 401', async () => {
  const { status } = await cron({ Authorization: 'Bearer bukan-secret-yang-benar' });
  assert.equal(status, 401);
});

test('header mirip Vercel TIDAK cukup untuk lolos', async () => {
  // Kombinasi yang meniru penjadwal Vercel, plus header yang bisa dipalsukan.
  const { status } = await cron({
    'x-vercel-cron': '1',
    'x-vercel-id': 'sin1::iad1::spoof-123',
    'user-agent': 'vercel-cron/1.0',
    'x-forwarded-for': '76.76.21.21',
    'x-real-ip': '76.76.21.21',
  });
  assert.equal(status, 401, 'header tidak boleh dipercaya sebagai bukti asal permintaan');
});

test('secret yang benar diterima dan mengembalikan bentuk hasil', async () => {
  const { status, body } = await cron({ Authorization: 'Bearer cron-guard-cron-secret-0123456789' });
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(typeof body.reminded, 'number');
  // Hasil drain antrean jam tenang harus ikut dilaporkan.
  assert.ok('quiet' in body, 'respons cron wajib melaporkan hasil drain jam tenang');
});
