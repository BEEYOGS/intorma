import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-ops-ext-w3-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-ops-ext-wave3-secret-32-chars!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { signAdminToken } = await import('./lib/middleware');
const { storeRepo } = await import('./store');
const { isAssetAvailableForWindow, summarizeJobCost } = await import('./lib/ops-ext-store');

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

test('migrasi 0021 dieksekusi di PGlite, idempoten, menegakkan constraint selisih kas & rollback guard', async () => {
  const db = await PGlite.create();
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0021-finance-assets-training-reservations.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0021-finance-assets-training-reservations.down.sql'), 'utf8');
  try {
    await db.exec(up);
    await db.exec(up);

    await db.query(
      `insert into cash_accounts (id, code, name, account_type, opening_balance)
       values ('a1', 'KAS1', 'Kas Kecil', 'petty_cash', 100000)`,
    );
    await assert.rejects(
      db.query(
        `insert into cash_closings (id, account_id, closing_date, expected_balance, counted_balance, variance, variance_note, closed_by)
         values ('c1', 'a1', '2026-12-28', 100000, 90000, -10000, '', 'admin')`,
      ),
      /check constraint|violates/i,
    );
    await db.query(
      `insert into assets (id, asset_code, name) values ('m1', 'MCH-1', 'Printer Banner')`,
    );
    await assert.rejects(db.exec(down), /assets/);
    await db.exec('ROLLBACK;');

    await db.query(`delete from assets where id = 'm1'`);
    await db.query(`delete from cash_accounts where id = 'a1'`);
    await db.exec(down);
  } finally {
    await db.close();
  }
});

test('job costing confidence dan jadwal downtime mesin', () => {
  const est = summarizeJobCost([
    { id: '1', order_code: 'INT-1', cost_type: 'material', amount: 50000, confidence: 'estimated', note: '', actor: 'admin', created_at: '' },
  ]);
  assert.equal(est.confidence, 'estimated');

  const part = summarizeJobCost([
    { id: '1', order_code: 'INT-1', cost_type: 'material', amount: 50000, confidence: 'partial_actual', note: '', actor: 'admin', created_at: '' },
  ]);
  assert.equal(part.confidence, 'partial_actual');

  assert.equal(
    isAssetAvailableForWindow({ id: 'm1', status: 'maintenance' }, [], '2026-12-28T08:00:00Z', '2026-12-28T10:00:00Z').available,
    false,
  );
  assert.equal(
    isAssetAvailableForWindow(
      { id: 'm1', status: 'active' },
      [{ asset_id: 'm1', status: 'open', downtime_start: '2026-12-28T09:00:00Z', downtime_end: '2026-12-28T12:00:00Z' }],
      '2026-12-28T08:00:00Z',
      '2026-12-28T10:00:00Z',
    ).available,
    false,
  );
});

test('API ops-ext menegakkan tutup kas beralasan, reservasi stok fisik-reservasi, maintenance, dan RBAC', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerWave3Password' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  // Kas & tutup kas
  const acc = await api('/api/admin/ops-ext/cash/accounts', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ code: 'KAS1', name: 'Kas Kecil', accountType: 'petty_cash', openingBalance: 500000 }),
  });
  assert.equal(acc.status, 201);

  const badClose = await api('/api/admin/ops-ext/cash/close', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ accountId: acc.body.account.id, closingDate: '2026-12-28', countedBalance: 480000, varianceNote: '' }),
  });
  assert.equal(badClose.status, 400);

  const okClose = await api('/api/admin/ops-ext/cash/close', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ accountId: acc.body.account.id, closingDate: '2026-12-28', countedBalance: 480000, varianceNote: 'Selisih beli lakban darurat' }),
  });
  assert.equal(okClose.status, 201);
  assert.equal(okClose.body.closing.variance, -20000);

  // Aset & maintenance
  const ast = await api('/api/admin/ops-ext/assets', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ assetCode: 'MCH-01', name: 'Printer Outdoor 3.2m', machineType: 'printer', hourlyRate: 45000 }),
  });
  assert.equal(ast.status, 201);
  assert.equal((await api('/api/admin/ops-ext/maintenance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ assetId: ast.body.asset.id, priority: 'critical', symptom: 'Head nozzle tersumbat total' }),
  })).status, 201);

  // Reservasi stok: menolak bila melebihi available (physical - reserved).
  const item = await storeRepo.createInventoryItem({ name: 'Flexi 340g', category: 'media', unit: 'meter', minimum_quantity: 10 });
  await storeRepo.recordInventoryMovement(item.id, 'in', 20, 'Stok awal uji', 'admin');
  const rsvOk = await api('/api/admin/ops-ext/reservations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ orderCode: 'INT-RSV01', inventoryItemId: item.id, qty: 15 }),
  });
  assert.equal(rsvOk.status, 201);
  const rsvOver = await api('/api/admin/ops-ext/reservations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ orderCode: 'INT-RSV02', inventoryItemId: item.id, qty: 10 }),
  });
  assert.equal(rsvOver.status, 409);

  // Release lalu reservasi ulang 10 meter harus berhasil.
  assert.equal((await api(`/api/admin/ops-ext/reservations/${rsvOk.body.reservation.id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ status: 'released' }),
  })).status, 200);
  assert.equal((await api('/api/admin/ops-ext/reservations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ orderCode: 'INT-RSV02', inventoryItemId: item.id, qty: 10 }),
  })).status, 201);

  // RBAC: FIELD_TEAM ditolak dari training & cash close.
  const orig = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['FIELD_TEAM'];
    const token = signAdminToken('kurir');
    assert.equal((await api('/api/admin/ops-ext', { headers: { authorization: `Bearer ${token}` } })).status, 403);
    assert.equal((await api('/api/admin/ops-ext/training', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ code: 'TRN-X', title: 'Bypass Training' }),
    })).status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = orig;
  }
});
