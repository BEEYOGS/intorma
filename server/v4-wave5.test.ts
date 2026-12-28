import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-v4-w5-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-v4-wave5-secret-key-32-chars!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { signAdminToken } = await import('./lib/middleware');
const { storeRepo } = await import('./store');
const { GET: nextV4Get, POST: nextV4Post } = await import('../app/api/admin/v4/route');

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

test('Next.js /api/admin/v4 enforces RBAC, anti-script custom field, multi-SPK, and rule conflict detection', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerWave5Password!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['ADMIN'];
    const adminToken = signAdminToken('staff-w5');

    // ADMIN ditolak 403 pada GET & POST custom_field/rule
    const deniedGet = await nextV4Get(
      new Request('http://localhost/api/admin/v4', { headers: { authorization: `Bearer ${adminToken}` } }),
    );
    assert.equal(deniedGet.status, 403);

    const deniedRule = await nextV4Post(
      new Request('http://localhost/api/admin/v4', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          kind: 'rule',
          rule: {
            id: 'r-denied',
            name: 'Denied Rule',
            domain: 'billing',
            trigger: 'invoice.overdue',
            priority: 10,
            enabled: true,
            conditions: [{ field: 'invoice.days_overdue', operator: '>=', value: 7 }],
            actions: [{ type: 'create_collection_task' }],
          },
        }),
      }),
    );
    assert.equal(deniedRule.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  // OWNER bisa membuat order item + SPK
  const itemRes = await nextV4Post(
    new Request('http://localhost/api/admin/v4', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        kind: 'order_item',
        order_code: 'INT-2026-W501',
        product_name: 'Spanduk Frontlite',
        qty: 2,
        unit_price: 75000,
      }),
    }),
  );
  assert.equal(itemRes.status, 201);
  const itemJson = (await itemRes.json()) as any;
  assert.equal(itemJson.item.line_total, 150000);

  const woRes = await nextV4Post(
    new Request('http://localhost/api/admin/v4', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        kind: 'work_order',
        orderCode: 'INT-2026-W501',
        orderItemId: itemJson.item.id,
        machineCode: 'UV-2',
      }),
    }),
  );
  assert.equal(woRes.status, 201);

  // Custom field dengan pola skrip ditolak 400
  const xssRes = await nextV4Post(
    new Request('http://localhost/api/admin/v4', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        kind: 'custom_field',
        entity: 'order',
        field_key: 'bad_field',
        label: '<script>alert(1)</script>',
        field_type: 'text',
      }),
    }),
  );
  assert.equal(xssRes.status, 400);

  // Rule konflik pada trigger sama terdeteksi
  const rulePayload = (id: string, name: string, actionType: string) => ({
    kind: 'rule',
    rule: {
      id,
      name,
      domain: 'billing',
      trigger: 'invoice.overdue_w5',
      priority: 50,
      enabled: true,
      conditions: [{ field: 'invoice.days_overdue', operator: '>=', value: 7 }],
      actions: [{ type: actionType }],
    },
  });
  const r1 = await nextV4Post(
    new Request('http://localhost/api/admin/v4', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify(rulePayload('r-w5-a', 'Tagih Otomatis A', 'create_collection_task')),
    }),
  );
  assert.equal(r1.status, 201);
  const r2 = await nextV4Post(
    new Request('http://localhost/api/admin/v4', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify(rulePayload('r-w5-b', 'Tahan Order B', 'hold_order_for_review')),
    }),
  );
  assert.equal(r2.status, 201);
  const r2Json = (await r2.json()) as any;
  assert.equal(Array.isArray(r2Json.conflicts), true);
  assert.ok(r2Json.conflicts.length >= 1, 'Konflik rule harus terdeteksi');

  // Express GET /api/bootstrap mengekspos policies non-rahasia live dari Config Registry
  const dpDraft = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ key: 'billing.dp_min_percent', value: 65, reason: 'Uji bootstrap live policy' }),
  });
  assert.equal(dpDraft.status, 201);
  const dpPub = await api(`/api/admin/config/${encodeURIComponent(dpDraft.body.draft.id)}/publish`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(dpPub.status, 200);

  const slaDraft = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ key: 'order.sla_warning_hours', value: 36, reason: 'Uji SLA warning live' }),
  });
  assert.equal(slaDraft.status, 201);
  const slaPub = await api(`/api/admin/config/${encodeURIComponent(slaDraft.body.draft.id)}/publish`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(slaPub.status, 200);

  const publicBoot = await api('/api/bootstrap');
  assert.equal(publicBoot.status, 200);
  assert.equal(publicBoot.body.policies.dpMinPercent, 65);
  assert.equal(publicBoot.body.policies.slaWarningHours, 36);
  assert.equal(typeof publicBoot.body.policies.slaCriticalHours, 'number');
  assert.equal(typeof publicBoot.body.policies.quietHoursStart, 'string');
});
