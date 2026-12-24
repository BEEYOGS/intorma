import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-password-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-secret-panjang-untuk-uji-32-karakter';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('../app');
const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

async function post(path: string, payload: Record<string, unknown>, token?: string) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

const AWAL = 'RahasiaAwal123';
const BARU = 'RahasiaBaru456';
let token = '';

test('bootstrap membuat akun admin lokal', async () => {
  const result = await post('/api/admin/bootstrap', { password: AWAL });
  assert.equal(result.status, 201);
  token = String(result.body.token);
  assert.ok(token.length > 20);
});

test('ganti password menolak password lama yang salah', async () => {
  const result = await post('/api/admin/password', { current: 'salah', next: BARU }, token);
  assert.equal(result.status, 401);
  assert.match(String(result.body.error), /tidak sesuai/);
});

test('ganti password menolak password baru terlalu pendek', async () => {
  const result = await post('/api/admin/password', { current: AWAL, next: 'pendek' }, token);
  assert.equal(result.status, 400);
  assert.match(String(result.body.error), /minimal 8/);
});

test('ganti password tanpa token ditolak', async () => {
  const result = await post('/api/admin/password', { current: AWAL, next: BARU });
  assert.equal(result.status, 401);
});

test('password baru langsung berlaku, password lama tidak', async () => {
  const changed = await post('/api/admin/password', { current: AWAL, next: BARU }, token);
  assert.equal(changed.status, 200);

  const baru = await post('/api/admin/login', { password: BARU });
  assert.equal(baru.status, 200);

  const lama = await post('/api/admin/login', { password: AWAL });
  assert.equal(lama.status, 401);
});
