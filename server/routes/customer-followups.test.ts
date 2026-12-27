import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-customer-followup-'));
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
const futureDate = '2099-01-02';

test('bootstrap owner dan siapkan pelanggan uji', async () => {
  const res = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'RahasiaAwal123' }),
  });
  assert.equal(res.status, 201);
  ownerToken = String(res.body.token || '');
  assert.ok(ownerToken.length > 20);

  const profile = await storeRepo.upsertCustomer({
    wa: '081200000011',
    name: 'Pelanggan Uji',
  });
  assert.equal(profile?.wa, '6281200000011');
});

test('jurnal follow-up menolak permintaan tanpa token', async () => {
  const getRes = await api('/api/admin/customers/followups');
  assert.equal(getRes.status, 401);
  const postRes = await api('/api/admin/customers/followups', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ customerWa: '6281200000011', outcome: 'minat' }),
  });
  assert.equal(postRes.status, 401);
});

test('owner mencatat follow-up: WA dinormalkan, catatan dirapikan, tersimpan di dashboard & daftar', async () => {
  const res = await api('/api/admin/customers/followups', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      customerWa: '0812-0000-0011',
      outcome: 'minat',
      note: '  siap order minggu depan  ',
      nextFollowUpAt: futureDate,
    }),
  });
  assert.equal(res.status, 201);
  const followUp = res.body.followUp;
  assert.equal(followUp.customer_wa, '6281200000011');
  assert.equal(followUp.outcome, 'minat');
  assert.equal(followUp.note, 'siap order minggu depan');
  assert.equal(followUp.next_follow_up_at, `${futureDate}T00:00:00.000Z`);
  assert.equal(followUp.created_by, 'admin');

  const list = await api('/api/admin/customers/followups?wa=6281200000011', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(list.status, 200);
  assert.equal(list.body.followUps.length, 1);
  assert.equal(list.body.followUps[0].id, followUp.id);

  const dash = await api('/api/admin/dashboard', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(dash.status, 200);
  assert.equal(dash.body.canFollowUpCustomers, true);
  assert.ok(
    dash.body.customerFollowUps.some((row: any) => row.id === followUp.id),
    'dashboard owner harus membawa jurnal follow-up',
  );

  const audits = await storeRepo.getAudits(30);
  const entry = audits.find((row) => row.action === 'CUSTOMER_FOLLOWUP_LOGGED');
  assert.ok(entry, 'audit follow-up wajib tercatat');
  assert.equal(JSON.stringify(entry).includes('6281200000011'), false, 'nomor pelanggan tidak boleh mentah di audit');
});

test('validasi input follow-up: nomor, hasil, catatan, tanggal, dan pelanggan tak dikenal', async () => {
  const post = (body: unknown) =>
    api('/api/admin/customers/followups', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify(body),
    });

  assert.equal((await post({ customerWa: 'abc', outcome: 'minat' })).status, 400);
  assert.equal((await post({ customerWa: '6281200000011', outcome: 'spam' })).status, 400);
  const tooLong = await post({
    customerWa: '6281200000011',
    outcome: 'minat',
    note: 'x'.repeat(281),
  });
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.body.error, /maksimal 280/i);
  const past = await post({
    customerWa: '6281200000011',
    outcome: 'minat',
    nextFollowUpAt: '2020-01-01',
  });
  assert.equal(past.status, 400);
  assert.match(past.body.error, /masa lalu/i);
  assert.equal(
    (await post({ customerWa: '628999999999', outcome: 'terhubung', note: 'x' })).status,
    404,
  );

  const badFilter = await api('/api/admin/customers/followups?wa=bukan-nomor', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(badFilter.status, 400);
});

test('role tanpa izin customers:followup ditolak 403 dan dashboard tidak membocorkan jurnal', async () => {
  const originalGetRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async (actor: string) =>
      actor === 'desainer1' ? ['DESIGNER'] : originalGetRoles.call(storeRepo, actor);
    const designerToken = signAdminToken('desainer1');

    const post = await api('/api/admin/customers/followups', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${designerToken}` },
      body: JSON.stringify({ customerWa: '6281200000011', outcome: 'terhubung', note: 'x' }),
    });
    assert.equal(post.status, 403);

    const list = await api('/api/admin/customers/followups', {
      headers: { authorization: `Bearer ${designerToken}` },
    });
    assert.equal(list.status, 403);

    const dash = await api('/api/admin/dashboard', {
      headers: { authorization: `Bearer ${designerToken}` },
    });
    assert.equal(dash.status, 200);
    assert.equal(dash.body.canFollowUpCustomers, false);
    assert.deepEqual(dash.body.customerFollowUps, []);

    (storeRepo as any).getAdminRoles = async (actor: string) =>
      actor === 'kasir1' ? ['ADMIN'] : originalGetRoles.call(storeRepo, actor);
    const adminToken = signAdminToken('kasir1');
    const allowed = await api('/api/admin/customers/followups', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        customerWa: '6281200000011',
        outcome: 'tidak_terjawab',
        note: 'belum dibalas',
        nextFollowUpAt: '2099-01-05',
      }),
    });
    assert.equal(allowed.status, 201);
    assert.equal(allowed.body.followUp.created_by, 'kasir1');
  } finally {
    (storeRepo as any).getAdminRoles = originalGetRoles;
  }
});
