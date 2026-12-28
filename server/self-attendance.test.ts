import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { ROLE_KEYS } from '../src/lib/rbac';
import { canAccessNavKey } from '../src/lib/workspace-session';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-self-att-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-self-att-secret-key-32-chars!!';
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

test('canAccessNavKey mengizinkan menu Absen Saya untuk semua 6 role', () => {
  for (const role of ROLE_KEYS) {
    assert.equal(canAccessNavKey(role, 'absen'), true, `${role} harus dapat membuka /admin/absen`);
  }
});

test('migrasi 0023 idempoten, unik case-insensitive, dan menolak rollback saat masih ada tautan', async () => {
  const db = await PGlite.create();
  const base0020 = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.sql'), 'utf8');
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0023-employee-user-link.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0023-employee-user-link.down.sql'), 'utf8');
  try {
    await db.exec(base0020);
    await db.exec(up);
    await db.exec(up);
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary, linked_username)
       values ('e1','EMP-1','Budi','PKWTT','2026-01-01',3600000,'budi-prod')`,
    );
    await assert.rejects(
      db.query(
        `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary, linked_username)
         values ('e2','EMP-2','Siti','PKWTT','2026-01-01',3600000,'BUDI-PROD')`,
      ),
    );
    await assert.rejects(db.exec(down), /Rollback 0023 ditolak/);
    await db.exec('ROLLBACK;');
    await db.query(`update employees set linked_username = null where id = 'e1'`);
    await db.exec(down);
  } finally {
    await db.close();
  }
});

test('absensi mandiri staf: isolasi akun, least privilege, clock-in/out berurutan, dan koreksi', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerSelfAttPassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  const emp1 = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-BUDI',
      full_name: 'Budi Produksi',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 3_700_000,
    }),
  });
  assert.equal(emp1.status, 201);
  const emp1Id = String(emp1.body.employee.id);

  const emp2 = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-SITI',
      full_name: 'Siti Desain',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 3_700_000,
    }),
  });
  assert.equal(emp2.status, 201);
  const emp2Id = String(emp2.body.employee.id);

  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('budi-prod');

    // Belum ditautkan -> linked: false, clock ditolak 409
    const unlinked = await api('/api/admin/ops/me/attendance', {
      headers: { authorization: `Bearer ${prodToken}` },
    });
    assert.equal(unlinked.status, 200);
    assert.equal(unlinked.body.linked, false);
    assert.equal(
      (await api('/api/admin/ops/me/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
        body: JSON.stringify({ eventType: 'clock_in' }),
      })).status,
      409,
    );

    // PRODUCTION dilarang mengelola HR / menautkan akun
    assert.equal(
      (await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1Id)}/link-user`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
        body: JSON.stringify({ username: 'budi-prod' }),
      })).status,
      403,
    );
    assert.equal((await api('/api/admin/ops/hr', { headers: { authorization: `Bearer ${prodToken}` } })).status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  // OWNER menautkan emp1 -> budi-prod; emp2 ke budi-prod ditolak 409
  const linked = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1Id)}/link-user`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ username: 'budi-prod' }),
  });
  assert.equal(linked.status, 200);
  assert.equal(
    (await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp2Id)}/link-user`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ username: 'BUDI-PROD' }),
    })).status,
    409,
  );

  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('budi-prod');

    // Clock in sukses (derived employee_id === emp1Id)
    const ci = await api('/api/admin/ops/me/attendance', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ eventType: 'clock_in', note: 'Shift pagi' }),
    });
    assert.equal(ci.status, 201);
    assert.equal(ci.body.event.employee_id, emp1Id);

    // Double clock_in ditolak 409
    assert.equal(
      (await api('/api/admin/ops/me/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
        body: JSON.stringify({ eventType: 'clock_in' }),
      })).status,
      409,
    );

    // Clock out sukses
    const co = await api('/api/admin/ops/me/attendance', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ eventType: 'clock_out', note: 'Selesai shift' }),
    });
    assert.equal(co.status, 201);
    assert.equal(co.body.event.employee_id, emp1Id);

    // Setelah pulang, clock_in kedua di hari yang sama WAJIB ditolak (409), bukan diterima.
    const clockInAgain = await api('/api/admin/ops/me/attendance', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ eventType: 'clock_in' }),
    });
    assert.equal(clockInAgain.status, 409);
    assert.match(String(clockInAgain.body.error), /sudah absen pulang/i);

    // Koreksi mandiri sukses
    const adj = await api('/api/admin/ops/me/attendance/adjustments', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({
        eventType: 'clock_in',
        adjustedEventAt: new Date().toISOString(),
        reason: 'Lupa tekan tombol saat tiba di workshop',
      }),
    });
    assert.equal(adj.status, 201);
    assert.equal(adj.body.adjustment.employee_id, emp1Id);

    // Tanggal koreksi tidak valid wajib 400 (bukan 500) dan tidak menambah data.
    const badSelfAdj = await api('/api/admin/ops/me/attendance/adjustments', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({
        eventType: 'clock_in',
        adjustedEventAt: 'bukan-tanggal',
        reason: 'Tanggal salah format',
      }),
    });
    assert.equal(badSelfAdj.status, 400);

    // Cek state akhir
    const me = await api('/api/admin/ops/me/attendance', {
      headers: { authorization: `Bearer ${prodToken}` },
    });
    assert.equal(me.status, 200);
    assert.equal(me.body.todayStatus, 'sudah_pulang');
    assert.equal(me.body.events.length, 2);
    assert.equal(me.body.adjustments.length, 1);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }
});
