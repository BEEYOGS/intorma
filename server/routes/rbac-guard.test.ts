import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-rbac-guard-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
process.env.NODE_ENV = 'test';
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

test('bootstrap owner admin', async () => {
  const res = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'RahasiaAwal123' }),
  });
  assert.equal(res.status, 201);
  ownerToken = String(res.body.token || '');
  assert.ok(ownerToken.length > 20);
  assert.deepEqual(res.body.roles, ['OWNER']);
  assert.ok(Array.isArray(res.body.permissions));
  assert.ok(res.body.permissions.includes('users:manage'));
});

test('guarded endpoints menolak tanpa token', async () => {
  const cases: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/admin/users' },
    { method: 'GET', path: '/api/admin/integrations' },
    { method: 'GET', path: '/api/admin/pricing-audit' },
    { method: 'PUT', path: '/api/admin/settings', body: { note: 'x' } },
    { method: 'POST', path: '/api/admin/services', body: { name: 'x' } },
    { method: 'POST', path: '/api/admin/inventory/items', body: { name: 'x', category: 'Bahan Utama', unit: 'lembar', minimum_quantity: 1 } },
  ];
  for (const c of cases) {
    const res = await api(c.path, {
      method: c.method,
      headers: { 'content-type': 'application/json' },
      ...(c.body ? { body: JSON.stringify(c.body) } : {}),
    });
    assert.equal(res.status, 401, `${c.method} ${c.path} harus 401 tanpa token`);
  }
});

test('owner dapat akses endpoint guarded (bukan 401/403)', async () => {
  const res = await api('/api/admin/users', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.users));
  assert.equal(res.body.users[0]?.roles?.[0], 'OWNER');
});

test('owner dapat membaca /api/admin/me dengan roles+permissions', async () => {
  const res = await api('/api/admin/me', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.actor, 'admin');
  assert.deepEqual(res.body.roles, ['OWNER']);
  assert.ok(res.body.permissions.includes('settings:manage'));
});

test('owner dapat akses integrations (guard settings:manage)', async () => {
  const res = await api('/api/admin/integrations', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  // status may be 200 depending on env; important: not 401/403
  assert.notEqual(res.status, 401);
  assert.notEqual(res.status, 403);
});
