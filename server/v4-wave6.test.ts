import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-v4-w6-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-v4-wave6-secret-key-32-chars!!';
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

test('Gelombang 6: cap diskon promo admin, default lead_days pemasok, status insiden, dan dispute AR', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerWave6Password!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  // Publish billing.max_discount_percent_admin = 12 & inventory.reorder_lead_days = 9
  const discDraft = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ key: 'billing.max_discount_percent_admin', value: 12, reason: 'Batas diskon admin 12%' }),
  });
  assert.equal(discDraft.status, 201);
  assert.equal(
    (await api(`/api/admin/config/${encodeURIComponent(discDraft.body.draft.id)}/publish`, {
      method: 'POST',
      headers: { authorization: `Bearer ${ownerToken}` },
    })).status,
    200,
  );

  const leadDraft = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ key: 'inventory.reorder_lead_days', value: 9, reason: 'Lead time pemasok 9 hari' }),
  });
  assert.equal(leadDraft.status, 201);
  assert.equal(
    (await api(`/api/admin/config/${encodeURIComponent(leadDraft.body.draft.id)}/publish`, {
      method: 'POST',
      headers: { authorization: `Bearer ${ownerToken}` },
    })).status,
    200,
  );

  // Pemasok tanpa lead_days memakai default Registry (9)
  const supRes = await api('/api/admin/suppliers', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ name: 'PT Bahan Cetak Kalbar', wa: '081234567890' }),
  });
  assert.equal(supRes.status, 201);
  assert.equal(supRes.body.supplier.lead_days, 9);

  // OWNER bisa membuat diskon 25% tetapi > 100% ditolak 400
  const ownerPromo = await api('/api/admin/promos', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ code: 'OWNER25', type: 'percent', value: 25 }),
  });
  assert.equal(ownerPromo.status, 201);

  const invalidPromo = await api('/api/admin/promos', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ code: 'BAD105', type: 'percent', value: 105 }),
  });
  assert.equal(invalidPromo.status, 400);

  // Non-OWNER tanpa settings:manage tetap ditolak 403 oleh gerbang RBAC;
  // pastikan nilai kebijakan billing.max_discount_percent_admin yang dipublikasikan terbaca live.
  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['ADMIN'];
    const adminToken = signAdminToken('admin-w6');

    const blockedPromo = await api('/api/admin/promos', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ code: 'ADM15', type: 'percent', value: 15 }),
    });
    assert.equal(blockedPromo.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }
  const snapCfg = await api('/api/admin/config', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(snapCfg.status, 200);
  assert.equal(snapCfg.body.effective['billing.max_discount_percent_admin'].value, 12);

  // Insiden: lapor -> update ke mitigated
  const issueRes = await api('/api/admin/ops/issues', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ module: 'printer', severity: 'P1', description: 'Head plotter tersumbat pada antrean pagi' }),
  });
  assert.equal(issueRes.status, 201);
  const incId = String(issueRes.body.incident.id);
  const updRes = await api(`/api/admin/ops/incidents/${encodeURIComponent(incId)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ status: 'mitigated', mitigation: 'Alihkan cetak ke mesin UV-1 sementara' }),
  });
  assert.equal(updRes.status, 200);
  assert.equal(updRes.body.incident.status, 'mitigated');

  // AR activity dispute
  const arRes = await api('/api/admin/ops/receivables/activity', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      orderCode: 'INT-DISP01',
      channel: 'wa',
      outcome: 'Pelanggan meminta cek ulang warna',
      status: 'disputed',
      disputeReason: 'Selisih warna batch cetak',
    }),
  });
  assert.equal(arRes.status, 201);
  assert.equal(arRes.body.case.status, 'disputed');
});
