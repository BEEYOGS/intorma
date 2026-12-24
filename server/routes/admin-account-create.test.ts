import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-acct-create-'));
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

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, init);
  return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
}

let ownerToken = '';
test('bootstrap owner', async () => {
  const res = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'RahasiaAwal123' }),
  });
  assert.equal(res.status, 201);
  ownerToken = String(res.body.token || '');
});

test('validasi: username/password kosong -> 400', async () => {
  const res = await api('/api/admin/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ username: '', password: 'short' }),
  });
  assert.equal(res.status, 400);
});

test('mode lokal: pembuatan akun ditolak (409)', async () => {
  const res = await api('/api/admin/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ username: 'divisi1', password: 'RahasiaDivisi123', roles: ['ADMIN'] }),
  });
  assert.equal(res.status, 409);
});

test('tanpa token -> 401', async () => {
  const res = await api('/api/admin/users', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'x', password: 'RahasiaDivisi123' }),
  });
  assert.equal(res.status, 401);
});
