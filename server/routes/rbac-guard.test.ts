import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-rbac-guard-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-secret-panjang-untuk-uji-32-karakter';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('../app');
const { signAdminToken } = await import('../lib/middleware');
const { storeRepo } = await import('../store');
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
    { method: 'GET', path: '/api/admin/dashboard' },
    { method: 'GET', path: '/api/admin/wa/gowa/chats' },
    { method: 'POST', path: '/api/admin/wa/gowa/send', body: { phone: '081200000000', message: 'tes' } },
    { method: 'GET', path: '/api/admin/spk/engine' },
    { method: 'GET', path: '/api/admin/inventory' },
    { method: 'GET', path: '/api/admin/procurement' },
    { method: 'PATCH', path: '/api/admin/orders/INT-010126001', body: { price: 1000 } },
    { method: 'PATCH', path: '/api/admin/orders/INT-010126001/field', body: { field: { note: 'x' } } },
    { method: 'PATCH', path: '/api/admin/orders/INT-010126001/design', body: { workflow: { design_note: 'x' } } },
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

test('file temp sensitif sudah tidak ada di root repo', () => {
  const root = join(process.cwd());
  for (const name of ['.tmp.xlsx', '.token.tmp', '.uji.pdf', '.uji2.pdf']) {
    assert.equal(existsSync(join(root, name)), false, `${name} harus sudah dihapus`);
  }
});

test('RBAC ketat lintas route, scoping dashboard, validasi Zod, audit sensitif, dan fail-closed', async () => {
  const created = await api('/api/admin/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      name: 'Klien Lapangan',
      wa: '081200000999',
      brief: 'Pemasangan banner depan toko',
      price: 150000,
    }),
  });
  assert.equal(created.status, 201);
  const code = String(created.body.order?.code ?? '');
  assert.ok(code);

  // Aktifkan field task oleh owner.
  const enableField = await api(`/api/admin/orders/${code}/field`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      field: { enabled: true, status: 'dijadwalkan', address: 'Jl. Merdeka No. 1, Singkawang' },
    }),
  });
  assert.equal(enableField.status, 200);

  // Zod: tolak harga negatif/tidak valid dan field asing.
  const badPrice = await api(`/api/admin/orders/${code}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ price: -500 }),
  });
  assert.equal(badPrice.status, 400);

  const extraField = await api(`/api/admin/orders/${code}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ price: 200000, injected: true }),
  });
  assert.equal(extraField.status, 400);

  // Owner ubah harga, status pembayaran, dan deadline -> tercatat di audit log.
  const nextDeadline = new Date(Date.now() + 86_400_000 * 3).toISOString();
  const ownerPatch = await api(`/api/admin/orders/${code}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      price: 225000,
      paid: true,
      payment_status: 'approved',
      deadline_at: nextDeadline,
      priority: 'urgent',
    }),
  });
  assert.equal(ownerPatch.status, 200);

  const audits = await storeRepo.getAudits(40);
  const actions = new Set(audits.filter((a) => a.target === code).map((a) => a.action));
  for (const expectedAction of [
    'ORDER_FIELD_UPDATED',
    'ORDER_PRICE_CHANGED',
    'ORDER_PAYMENT_CHANGED',
    'ORDER_DEADLINE_CHANGED',
    'ORDER_PRIORITY_CHANGED',
  ]) {
    assert.ok(actions.has(expectedAction), `audit ${expectedAction} wajib tercatat`);
  }

  // Isolasi password: expectedActor lain tidak boleh mengganti password admin.
  const crossChange = await storeRepo.changeAdminPassword('RahasiaAwal123', 'RahasiaBaru999', 'other-user');
  assert.equal(crossChange.ok, false);
  assert.equal(crossChange.status, 401);

  const originalGetRoles = (storeRepo as any).getAdminRoles;
  try {
    // FIELD_TEAM: hanya lapangan; tolak harga/bayar/desain/inventaris/pengadaan/SPK engine.
    (storeRepo as any).getAdminRoles = async () => ['FIELD_TEAM'];
    const fieldToken = signAdminToken('kurir1');
    assert.equal((await api('/api/admin/inventory', { headers: { authorization: `Bearer ${fieldToken}` } })).status, 403);
    assert.equal((await api('/api/admin/procurement', { headers: { authorization: `Bearer ${fieldToken}` } })).status, 403);
    assert.equal((await api('/api/admin/spk/engine', { headers: { authorization: `Bearer ${fieldToken}` } })).status, 403);
    assert.equal(
      (await api(`/api/admin/orders/${code}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${fieldToken}` },
        body: JSON.stringify({ price: 1, paid: true }),
      })).status,
      403,
    );
    assert.equal(
      (await api(`/api/admin/orders/${code}/design`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${fieldToken}` },
        body: JSON.stringify({ workflow: { design_note: 'bypass' } }),
      })).status,
      403,
    );
    const fieldDash = await api('/api/admin/dashboard', { headers: { authorization: `Bearer ${fieldToken}` } });
    assert.equal(fieldDash.status, 200);
    assert.deepEqual(fieldDash.body.audits, []);
    assert.deepEqual(fieldDash.body.customers, []);
    assert.ok(fieldDash.body.orders.every((o: any) => o.workflow?.field?.enabled === true));

    const fieldUpdate = await api(`/api/admin/orders/${code}/field`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${fieldToken}` },
      body: JSON.stringify({
        field: { enabled: true, status: 'berangkat', address: 'Jl. Merdeka No. 1, Singkawang' },
      }),
    });
    assert.equal(fieldUpdate.status, 200);
    assert.equal(fieldUpdate.body.order.workflow.field.status, 'berangkat');

    // PRODUCTION: boleh baca inventaris, tolak pengadaan & tolak ubah harga/paid.
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('prod1');
    assert.equal((await api('/api/admin/inventory', { headers: { authorization: `Bearer ${prodToken}` } })).status, 200);
    assert.equal((await api('/api/admin/procurement', { headers: { authorization: `Bearer ${prodToken}` } })).status, 403);
    assert.equal(
      (await api(`/api/admin/orders/${code}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
        body: JSON.stringify({ price: 1 }),
      })).status,
      403,
    );

    // ADMIN: tidak boleh memanggil design:final_check.
    (storeRepo as any).getAdminRoles = async () => ['ADMIN'];
    const adminToken = signAdminToken('kasir1');
    assert.equal(
      (await api(`/api/admin/orders/${code}/design`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ workflow: { design_stage: 'siap' } }),
      })).status,
      403,
    );

    // DESIGNER: boleh update design_note, namun tidak boleh mengubah workflow.field.address.
    (storeRepo as any).getAdminRoles = async () => ['DESIGNER'];
    const designerToken = signAdminToken('desainer1');
    const designUpdate = await api(`/api/admin/orders/${code}/design`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${designerToken}` },
      body: JSON.stringify({
        workflow: {
          design_note: 'Layout siap cek',
          field: { address: 'Alamat Palsu', status: 'batal' },
        },
      }),
    });
    assert.equal(designUpdate.status, 200);
    assert.equal(designUpdate.body.order.workflow.design_note, 'Layout siap cek');
    assert.equal(designUpdate.body.order.workflow.field.address, 'Jl. Merdeka No. 1, Singkawang');
    assert.equal(designUpdate.body.order.workflow.field.status, 'berangkat');

    // Fail-closed: error DB pada getAdminRoles tidak boleh eskalasi ke OWNER.
    (storeRepo as any).getAdminRoles = async () => {
      throw new Error('DB down');
    };
    const brokenToken = signAdminToken('broken');
    assert.equal((await api('/api/admin/me', { headers: { authorization: `Bearer ${brokenToken}` } })).status, 403);
    assert.equal((await api('/api/admin/dashboard', { headers: { authorization: `Bearer ${brokenToken}` } })).status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = originalGetRoles;
  }
});
