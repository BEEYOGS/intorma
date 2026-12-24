/**
 * Login admin harus gagal cepat dan jelas saat produksi berjalan tanpa ADMIN_SECRET.
 * Token HMAC tidak bisa diverifikasi lintas instance tanpa secret tetap, jadi
 * menolak login lebih jujur daripada membiarkan admin menebak-nebak.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-admin-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
// Test ini meniru NODE_ENV=production hanya untuk menguji gerbang login admin;
// penyimpanan JSON sementara dipilih secara sadar (lihat store.ts F-2).
process.env.INTORMA_ALLOW_EPHEMERAL_STORE = '1';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'production';
delete process.env.ADMIN_SECRET;
delete process.env.SESSION_SECRET;

const { createApiApp } = await import('../app');

const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  delete process.env.ADMIN_SECRET;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

async function post(path: string, payload: Record<string, unknown>) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

test('produksi tanpa ADMIN_SECRET menolak login dengan pesan konfigurasi', async () => {
  const result = await post('/api/admin/login', { password: 'apa-saja' });
  assert.equal(result.status, 503);
  assert.equal(result.body.secretMissing, true);
  assert.match(String(result.body.error), /ADMIN_SECRET/);

  const status = await fetch(`${baseUrl}/api/admin/auth-status`).then((res) => res.json() as Promise<Record<string, unknown>>);
  assert.equal(status.secretRequired, true);
  assert.equal(status.secretConfigured, false);
});

test('setelah ADMIN_SECRET diset, login kembali memeriksa kata sandi', async () => {
  process.env.ADMIN_SECRET = 'rahasia-uji-yang-cukup-panjang';
  const result = await post('/api/admin/login', { password: 'kata-sandi-salah' });
  assert.equal(result.status, 401);
  assert.equal(result.body.secretMissing, undefined);
});
