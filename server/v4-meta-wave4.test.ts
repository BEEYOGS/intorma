import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-v4-meta-w4-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-v4-meta-wave4-secret-32-chars!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { signAdminToken } = await import('./lib/middleware');
const { storeRepo } = await import('./store');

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

test('migrasi 0022 dieksekusi di PGlite, idempoten, dan menolak rollback saat berisi SPK', async () => {
  const db = await PGlite.create();
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0022-multi-spk-rules-custom-fields.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0022-multi-spk-rules-custom-fields.down.sql'), 'utf8');
  try {
    await db.exec(up);
    await db.exec(up);
    await db.query(
      `insert into work_orders (id, spk_number, order_code, created_by) values ('w1','SPK-1','INT-1','admin')`,
    );
    await assert.rejects(db.exec(down), /work_orders/);
    await db.exec('ROLLBACK;');
    await db.query(`delete from work_orders where id = 'w1'`);
    await db.exec(down);
  } finally {
    await db.close();
  }
});

test('multi-SPK, custom field anti-script, business rules allowlist, dan RBAC', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerWave4Password' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  const item1 = await api('/api/admin/v4/order-items', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ order_code: 'INT-MIX01', product_name: 'Spanduk Outdoor', width_mm: 3000, height_mm: 1000, qty: 2, unit_price: 90000 }),
  });
  assert.equal(item1.status, 201);
  assert.equal(item1.body.item.line_total, 180000);

  const wo1 = await api('/api/admin/v4/work-orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ orderCode: 'INT-MIX01', orderItemId: item1.body.item.id, machineCode: 'OUTDOOR-320' }),
  });
  const wo2 = await api('/api/admin/v4/work-orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ orderCode: 'INT-MIX01', orderItemId: item1.body.item.id, machineCode: 'CUTTING-01' }),
  });
  assert.equal(wo1.status, 201);
  assert.equal(wo2.status, 201);
  assert.notEqual(wo1.body.workOrder.spk_number, wo2.body.workOrder.spk_number);

  const xssField = await api('/api/admin/v4/custom-fields', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ entity: 'order', field_key: 'bad_field', label: '<script>alert(1)</script>', field_type: 'text' }),
  });
  assert.equal(xssField.status, 400);

  const okField = await api('/api/admin/v4/custom-fields', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ entity: 'order', field_key: 'lokasi_pasang', label: 'Lokasi Pemasangan', field_type: 'text' }),
  });
  assert.equal(okField.status, 201);

  const badRule = await api('/api/admin/v4/rules', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      id: 'r-bad',
      name: 'Bypass bayar',
      domain: 'billing',
      trigger: 'invoice.due_soon',
      priority: 1,
      enabled: true,
      conditions: [{ field: 'invoice.balance_due', operator: '>', value: 0 }],
      actions: [{ type: 'mark_paid_without_verification' }],
    }),
  });
  assert.equal(badRule.status, 400);

  const orig = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['ADMIN'];
    const adminToken = signAdminToken('kasir');
    assert.equal((await api('/api/admin/v4', { headers: { authorization: `Bearer ${adminToken}` } })).status, 403);
    assert.equal((await api('/api/admin/v4/custom-fields', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ entity: 'order', field_key: 'ok_k', label: 'Ok', field_type: 'text' }),
    })).status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = orig;
  }
});
