import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-config-api-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-config-secret-panjang-32-karakter!!';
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

test('migrasi 0019 dieksekusi di PGlite, idempoten, menegakkan constraint SK verified, dan menolak rollback saat berisi data', async () => {
  const db = await PGlite.create();
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0019-config-registry.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0019-config-registry.down.sql'), 'utf8');
  try {
    await db.exec(up);
    await db.exec(up);

    // Status verified tanpa SK/sumber wajib ditolak constraint DB.
    await assert.rejects(
      db.query(
        `insert into wage_minimum_rules
           (id, province_code, province_name, regency_code, regency_name, minimum_type, amount, valid_from, verification_status)
         values ('bad-umk','61','Kalimantan Barat','6102','Kab. Mempawah','UMK',3533412,'2027-01-01','verified')`,
      ),
      /check constraint|violates/i,
    );

    await db.query(
      `insert into wage_minimum_rules
         (id, province_code, province_name, regency_code, regency_name, minimum_type, amount, valid_from, decree_number, source_document_url, verification_status)
       values ('ok-umk','61','Kalimantan Barat','6102','Kab. Mempawah','UMK',3533412,'2027-01-01','SK-1/2026','https://jdih.kalbarprov.go.id/1','verified')`,
    );

    // Rollback harus ditolak bila sudah ada data.
    await assert.rejects(db.exec(down), /wage_minimum_rules/);
    await db.exec('ROLLBACK;');

    await db.query(`delete from wage_minimum_rules where id = 'ok-umk'`);
    await db.exec(down);
  } finally {
    await db.close();
  }
});

test('API Owner Control Center menegakkan RBAC, guardrail lock, draft->publish->rollback, dan validasi UMK', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerPassword123' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  // Anonim ditolak 401.
  assert.equal((await api('/api/admin/config')).status, 401);

  // Non-OWNER ditolak 403 walau membawa token sah.
  const origGetRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['ADMIN'];
    const adminToken = signAdminToken('kasir1');
    assert.equal(
      (await api('/api/admin/config', { headers: { authorization: `Bearer ${adminToken}` } })).status,
      403,
    );
    assert.equal(
      (await api('/api/admin/config/draft', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ key: 'billing.dp_min_percent', value: 60 }),
      })).status,
      403,
    );
  } finally {
    (storeRepo as any).getAdminRoles = origGetRoles;
  }

  // Guardrail wajib ditolak bahkan untuk OWNER.
  const disableAudit = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ key: 'security.audit_log.enabled', value: false }),
  });
  assert.equal(disableAudit.status, 403);

  // Draft -> Publish -> Cache epoch naik -> Rollback versi baru.
  const draftRes = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      key: 'billing.dp_min_percent',
      value: 70,
      reason: 'Kebijakan DP baru untuk order custom',
    }),
  });
  assert.equal(draftRes.status, 201);
  const v1Id = String(draftRes.body.draft.id);
  assert.match(draftRes.body.impact.examples[0].after, /70%/);

  const pubRes = await api(`/api/admin/config/${v1Id}/publish`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(pubRes.status, 200);
  const epochAfterPub = pubRes.body.cacheEpoch;

  const snapAfterPub = await api('/api/admin/config', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(snapAfterPub.status, 200);
  assert.equal(snapAfterPub.body.effective['billing.dp_min_percent'].value, 70);

  const rollbackRes = await api(`/api/admin/config/${v1Id}/rollback`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ reason: 'Kembali ke referensi v1 setelah evaluasi' }),
  });
  assert.equal(rollbackRes.status, 200);
  assert.equal(rollbackRes.body.restored.version_number, 2);
  assert.ok(rollbackRes.body.cacheEpoch > epochAfterPub);

  // UMK verified tanpa SK/sumber ditolak 400.
  const badWage = await api('/api/admin/config/wage-rules', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      province_code: '61',
      province_name: 'Kalimantan Barat',
      regency_code: '6102',
      regency_name: 'Kabupaten Mempawah',
      minimum_type: 'UMK',
      amount: 3533412,
      valid_from: '2027-01-01',
      verification_status: 'verified',
    }),
  });
  assert.equal(badWage.status, 400);
});
