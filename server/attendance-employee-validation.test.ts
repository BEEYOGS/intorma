/**
 * Uji validasi employee & tanggal pada absensi/koreksi:
 * - `employeeId` yang tidak ada harus 404 di jalur JSON maupun SQL (sebelumnya
 *   jalur JSON menyimpan koreksi yatim dan jalur SQL Postgres melempar error FK
 *   500).
 * - Tanggal tidak valid juga ditolak 400 di lapisan `opsRepo` (bukan melempar
 *   RangeError saat dipanggil langsung).
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { setStoreSqlForTests } from './store';
import type { PgCompatSql } from './store';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-att-validate-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-att-validate-secret-32-chars!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { opsRepo } = await import('./lib/ops-store');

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

function pgliteAdapter(db: PGlite): PgCompatSql {
  const query = async (text: string, params: unknown[] = []) => {
    const result = await db.query(text, params as unknown[]);
    return result.rows as Record<string, unknown>[];
  };
  return {
    query,
    transaction: async <T>(work: (tx: { query: (text: string, params?: unknown[]) => Promise<unknown[]> }) => Promise<T>) => {
      await db.exec('begin');
      try {
        const value = await work({ query });
        await db.exec('commit');
        return value;
      } catch (error) {
        await db.exec('rollback');
        throw error;
      }
    },
  };
}

test('API JSON: absensi & koreksi untuk karyawan tak dikenal ditolak 404, bukan 201', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerValidatePassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  const ghostAttendance = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: 'emp-hantu', eventType: 'clock_in' }),
  });
  assert.equal(ghostAttendance.status, 404);

  const ghostAdjustment = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employeeId: 'emp-hantu',
      eventType: 'clock_in',
      adjustedEventAt: '2026-12-27T01:00:00.000Z',
      reason: 'Karyawan tidak ada di data',
    }),
  });
  assert.equal(ghostAdjustment.status, 404);
  assert.match(String(ghostAdjustment.body.error), /tidak ditemukan/i);

  // Jalur langsung opsRepo juga menolak tanggal tidak valid dengan 400 (tidak melempar).
  const badManualDate = await opsRepo.recordAttendance({
    employeeId: 'emp-hantu',
    eventType: 'clock_in',
    eventAt: 'bukan-tanggal',
    actor: 'admin',
  });
  assert.equal(badManualDate.ok, false);
  if (!badManualDate.ok) assert.equal(badManualDate.status, 400);
  const badAdjDate = await opsRepo.requestAttendanceAdjustment({
    employeeId: 'emp-hantu',
    eventType: 'clock_in',
    adjustedEventAt: 'bukan-tanggal',
    reason: 'Tanggal salah format',
    actor: 'admin',
  });
  assert.equal(badAdjDate.ok, false);
  if (!badAdjDate.ok) assert.equal(badAdjDate.status, 400);

  // Karyawan nyata tetap bisa dibuatkan koreksi (201).
  const emp = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-VALID',
      full_name: 'Dewi Valid',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 3_700_000,
    }),
  });
  assert.equal(emp.status, 201);
  const empId = String(emp.body.employee.id);
  const validAdj = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employeeId: empId,
      eventType: 'clock_in',
      adjustedEventAt: '2026-12-27T01:00:00.000Z',
      reason: 'Lupa absen masuk pagi',
    }),
  });
  assert.equal(validAdj.status, 201);
  assert.equal(validAdj.body.adjustment.status, 'pending');

  // Snapshot tidak boleh menyimpan koreksi untuk karyawan hantu.
  const snap = await api('/api/admin/ops/hr', { headers: { authorization: `Bearer ${ownerToken}` } });
  assert.equal(snap.status, 200);
  assert.equal(
    (snap.body.attendanceAdjustments as Array<{ employee_id: string }>).some((a) => a.employee_id === 'emp-hantu'),
    false,
  );
});

test('PGlite: jalur SQL mengembalikan 404 untuk karyawan tak dikenal (bukan error FK 500)', async () => {
  const db = await PGlite.create();
  try {
    const migrationsDir = join(process.cwd(), 'db', 'migrations');
    for (const name of readdirSync(migrationsDir)
      .filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql'))
      .sort()) {
      await db.exec(readFileSync(join(migrationsDir, name), 'utf8'));
    }
    setStoreSqlForTests(pgliteAdapter(db));

    const ghostEvent = await opsRepo.recordAttendance({
      employeeId: 'e-hantu',
      eventType: 'clock_in',
      actor: 'admin',
    });
    assert.equal(ghostEvent.ok, false);
    if (!ghostEvent.ok) assert.equal(ghostEvent.status, 404);

    const ghostAdj = await opsRepo.requestAttendanceAdjustment({
      employeeId: 'e-hantu',
      eventType: 'clock_in',
      adjustedEventAt: '2026-12-27T01:00:00.000Z',
      reason: 'Karyawan tidak ada',
      actor: 'admin',
    });
    assert.equal(ghostAdj.ok, false);
    if (!ghostAdj.ok) assert.equal(ghostAdj.status, 404);

    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e-valid','EMP-PG-VALID','Dewi Pg','PKWTT','2026-01-01',3600000)`,
    );
    const validEvent = await opsRepo.recordAttendance({
      employeeId: 'e-valid',
      eventType: 'clock_in',
      actor: 'admin',
    });
    assert.equal(validEvent.ok, true);

    const validAdj = await opsRepo.requestAttendanceAdjustment({
      employeeId: 'e-valid',
      eventType: 'clock_out',
      adjustedEventAt: '2026-12-27T10:00:00.000Z',
      reason: 'Salah jam pulang',
      actor: 'admin',
    });
    assert.equal(validAdj.ok, true);
    if (validAdj.ok) assert.equal(validAdj.adjustment.employee_id, 'e-valid');
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});
