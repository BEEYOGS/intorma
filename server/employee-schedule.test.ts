/**
 * Uji jadwal kerja khusus per karyawan (migrasi 0026):
 * - Jadwal khusus mengalahkan konfigurasi global untuk perhitungan telat /
 *   pulang awal dan tampilan absensi mandiri karyawan tersebut.
 * - Karyawan lain tanpa jadwal khusus tetap memakai jadwal global.
 * - Validasi HH:mm, urutan jam, rentang menit, karyawan hantu 404, hak akses.
 * - Jalur SQL diuji nyata dengan PGlite (migrasi, upsert, hapus, fallback).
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
import type { PgCompatSql } from './store';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-emp-sched-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-emp-sched-secret-32-chars!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { signAdminToken } = await import('./lib/middleware');
const { storeRepo, setStoreSqlForTests } = await import('./store');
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

test('migrasi 0026 idempoten, menegakkan check jam/rentang, dan menolak rollback saat berisi jadwal', async () => {
  const db = await PGlite.create();
  const m20 = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.sql'), 'utf8');
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0026-employee-work-schedules.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0026-employee-work-schedules.down.sql'), 'utf8');
  try {
    await db.exec(m20);
    await db.exec(up);
    await db.exec(up);
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e1','EMP-WS','Rani','PKWTT','2026-01-01',3600000)`,
    );
    await assert.rejects(
      db.query(
        `insert into employee_work_schedules (employee_id, shift_start_time, shift_end_time, updated_by)
         values ('e1','25:00','17:00','owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into employee_work_schedules (employee_id, shift_start_time, shift_end_time, break_duration_minutes, updated_by)
         values ('e1','08:00','17:00',300,'owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into employee_work_schedules (employee_id, shift_start_time, shift_end_time, updated_by)
         values ('e-hantu','08:00','17:00','owner')`,
      ),
      /foreign key|violates/i,
    );
    await db.query(
      `insert into employee_work_schedules
         (employee_id, shift_start_time, shift_end_time, break_duration_minutes, late_tolerance_minutes, updated_by)
       values ('e1','09:00','18:00',60,5,'owner')`,
    );
    await assert.rejects(db.exec(down), /Rollback 0026 ditolak/);
    await db.exec('ROLLBACK;');
    await db.query(`delete from employee_work_schedules where employee_id = 'e1'`);
    await db.exec(down);
    const gone = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public' and table_name='employee_work_schedules'",
    );
    assert.equal(gone.rows[0].n, 0, 'rollback menghapus tabel jadwal khusus');
  } finally {
    await db.close();
  }
});

test('API JSON: jadwal khusus karyawan menimpa jadwal global untuk telat/pulang awal & absensi mandiri', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerEmpSchedulePassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` };

  const mkEmp = async (code: string, name: string) => {
    const res = await api('/api/admin/ops/hr/employees', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        employee_code: code,
        full_name: name,
        employment_type: 'PKWTT',
        regency_code: '6172',
        job_grade: 'G2',
        employment_start_date: '2026-01-01',
        basic_salary: 3_700_000,
      }),
    });
    assert.equal(res.status, 201);
    return String(res.body.employee.id);
  };
  const emp1 = await mkEmp('EMP-WS1', 'Rani Khusus');
  const emp2 = await mkEmp('EMP-WS2', 'Budi Global');

  let snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.status, 200);
  assert.deepEqual(snap.body.workSchedules, []);

  // Validasi input jadwal
  const badTime = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '25:00', shiftEndTime: '17:00', breakDurationMinutes: 90, lateToleranceMinutes: 10 }),
  });
  assert.equal(badTime.status, 400);
  const reversed = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '17:00', shiftEndTime: '08:00', breakDurationMinutes: 90, lateToleranceMinutes: 10 }),
  });
  assert.equal(reversed.status, 400);
  const sameTime = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '08:00', shiftEndTime: '08:00', breakDurationMinutes: 90, lateToleranceMinutes: 10 }),
  });
  assert.equal(sameTime.status, 400);
  const badBreak = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '08:00', shiftEndTime: '17:00', breakDurationMinutes: 300, lateToleranceMinutes: 10 }),
  });
  assert.equal(badBreak.status, 400);
  const badTol = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '08:00', shiftEndTime: '17:00', breakDurationMinutes: 90, lateToleranceMinutes: 61 }),
  });
  assert.equal(badTol.status, 400);

  // Karyawan hantu 404
  const ghostPut = await api('/api/admin/ops/hr/employees/emp-hantu/schedule', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '08:00', shiftEndTime: '17:00', breakDurationMinutes: 90, lateToleranceMinutes: 10 }),
  });
  assert.equal(ghostPut.status, 404);
  const ghostDelete = await api('/api/admin/ops/hr/employees/emp-hantu/schedule', { method: 'DELETE', headers });
  assert.equal(ghostDelete.status, 404);

  // Role PRODUCTION tidak boleh mengubah jadwal
  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('rani-ws-prod');
    const forbiddenPut = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ shiftStartTime: '09:00', shiftEndTime: '18:00', breakDurationMinutes: 60, lateToleranceMinutes: 5 }),
    });
    assert.equal(forbiddenPut.status, 403);
    const forbiddenDelete = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${prodToken}` },
    });
    assert.equal(forbiddenDelete.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  // Set jadwal khusus emp1: 09:30–18:30, istirahat 45, toleransi 0
  const put1 = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '09:30', shiftEndTime: '18:30', breakDurationMinutes: 45, lateToleranceMinutes: 0 }),
  });
  assert.equal(put1.status, 200);
  assert.equal(put1.body.schedule.employee_id, emp1);
  assert.equal(put1.body.schedule.shift_start_time, '09:30');
  assert.equal(put1.body.schedule.shift_end_time, '18:30');
  assert.equal(put1.body.schedule.break_duration_minutes, 45);
  assert.equal(put1.body.schedule.late_tolerance_minutes, 0);

  // Upsert kedua tidak menggandakan baris
  const put2 = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ shiftStartTime: '09:30', shiftEndTime: '18:30', breakDurationMinutes: 60, lateToleranceMinutes: 15 }),
  });
  assert.equal(put2.status, 200);
  assert.equal(put2.body.schedule.break_duration_minutes, 60);
  snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.body.workSchedules.length, 1);
  assert.equal(snap.body.workSchedules[0].employee_id, emp1);
  assert.equal(snap.body.workSchedules[0].late_tolerance_minutes, 15);

  // Global default 08:00–17:00 toleransi 10.
  // 08:15 WIB: emp1 (mulai 09:30) belum telat; emp2 (global 08:00) telat 15 mnt.
  const inEmp1 = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers,
    body: JSON.stringify({ employeeId: emp1, eventType: 'clock_in', eventAt: '2026-12-27T01:15:00.000Z' }),
  });
  assert.equal(inEmp1.status, 201);
  assert.equal(inEmp1.body.attendanceCheck.shiftStartTime, '09:30');
  assert.equal(inEmp1.body.attendanceCheck.lateMinutes, 0);
  assert.equal(inEmp1.body.attendanceCheck.isLate, false);
  const inEmp2 = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers,
    body: JSON.stringify({ employeeId: emp2, eventType: 'clock_in', eventAt: '2026-12-27T01:15:00.000Z' }),
  });
  assert.equal(inEmp2.status, 201);
  assert.equal(inEmp2.body.attendanceCheck.shiftStartTime, '08:00');
  assert.equal(inEmp2.body.attendanceCheck.lateMinutes, 15);
  assert.equal(inEmp2.body.attendanceCheck.isLate, true);

  // 17:30 WIB: emp1 (pulang 18:30) pulang awal 60 mnt; emp2 (global 17:00) tidak pulang awal.
  const outEmp1 = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers,
    body: JSON.stringify({ employeeId: emp1, eventType: 'clock_out', eventAt: '2026-12-27T10:30:00.000Z' }),
  });
  assert.equal(outEmp1.status, 201);
  assert.equal(outEmp1.body.attendanceCheck.earlyLeaveMinutes, 60);
  assert.equal(outEmp1.body.attendanceCheck.isEarlyLeave, true);
  const outEmp2 = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers,
    body: JSON.stringify({ employeeId: emp2, eventType: 'clock_out', eventAt: '2026-12-27T10:30:00.000Z' }),
  });
  assert.equal(outEmp2.status, 201);
  assert.equal(outEmp2.body.attendanceCheck.earlyLeaveMinutes, 0);
  assert.equal(outEmp2.body.attendanceCheck.isEarlyLeave, false);

  // Absensi mandiri memakai jadwal khusus karyawan yang tertaut.
  const link = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/link-user`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ username: 'rani-ws-prod' }),
  });
  assert.equal(link.status, 200);
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const token = signAdminToken('rani-ws-prod');
    const me = await api('/api/admin/ops/me/attendance', { headers: { authorization: `Bearer ${token}` } });
    assert.equal(me.status, 200);
    assert.equal(me.body.schedule.shiftStartTime, '09:30');
    assert.equal(me.body.schedule.shiftEndTime, '18:30');
    assert.equal(me.body.schedule.breakDurationMinutes, 60);
    assert.equal(me.body.schedule.lateToleranceMinutes, 15);
    const selfIn = await api('/api/admin/ops/me/attendance', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ eventType: 'clock_in' }),
    });
    assert.equal(selfIn.status, 201);
    assert.equal(selfIn.body.attendanceCheck.shiftStartTime, '09:30');
    assert.equal(selfIn.body.attendanceCheck.lateToleranceMinutes, 15);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  // Hapus jadwal khusus -> kembali ke global, snapshot kosong, hapus ulang cleared false
  const del1 = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, { method: 'DELETE', headers });
  assert.equal(del1.status, 200);
  assert.equal(del1.body.cleared, true);
  snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.body.workSchedules.length, 0);
  const delAgain = await api(`/api/admin/ops/hr/employees/${encodeURIComponent(emp1)}/schedule`, { method: 'DELETE', headers });
  assert.equal(delAgain.status, 200);
  assert.equal(delAgain.body.cleared, false);
  const afterClear = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers,
    body: JSON.stringify({ employeeId: emp1, eventType: 'clock_in', eventAt: '2026-12-28T01:15:00.000Z' }),
  });
  assert.equal(afterClear.status, 201);
  assert.equal(afterClear.body.attendanceCheck.shiftStartTime, '08:00', 'setelah dihapus kembali ke jadwal global');
});

test('PGlite: jadwal khusus lewat SQL (upsert, override, fallback, hapus, snapshot)', async () => {
  const db = await PGlite.create();
  try {
    const migrationsDir = join(process.cwd(), 'db', 'migrations');
    for (const name of readdirSync(migrationsDir)
      .filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql'))
      .sort()) {
      await db.exec(readFileSync(join(migrationsDir, name), 'utf8'));
    }
    setStoreSqlForTests(pgliteAdapter(db));
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values
         ('e-ws1','EMP-PG-WS1','Rani Pg','PKWTT','2026-01-01',3600000),
         ('e-ws2','EMP-PG-WS2','Budi Pg','PKWTT','2026-01-01',3600000)`,
    );

    const globalSched = await opsRepo.resolveWorkSchedule();
    assert.deepEqual(globalSched, {
      shiftStartTime: '08:00',
      shiftEndTime: '17:00',
      breakDurationMinutes: 90,
      lateToleranceMinutes: 10,
    });

    const ghostSet = await opsRepo.setEmployeeWorkSchedule({
      employeeId: 'e-hantu',
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      breakDurationMinutes: 60,
      lateToleranceMinutes: 5,
      actor: 'owner',
    });
    assert.equal(ghostSet.ok, false);
    if (!ghostSet.ok) assert.equal(ghostSet.status, 404);
    const ghostClear = await opsRepo.clearEmployeeWorkSchedule({ employeeId: 'e-hantu', actor: 'owner' });
    assert.equal(ghostClear.ok, false);
    if (!ghostClear.ok) assert.equal(ghostClear.status, 404);

    const set1 = await opsRepo.setEmployeeWorkSchedule({
      employeeId: 'e-ws1',
      shiftStartTime: '10:00',
      shiftEndTime: '19:00',
      breakDurationMinutes: 45,
      lateToleranceMinutes: 15,
      actor: 'owner',
    });
    assert.equal(set1.ok, true);
    if (!set1.ok) return;
    assert.equal(set1.schedule.shift_start_time, '10:00');
    assert.equal(set1.schedule.updated_by, 'owner');

    const set2 = await opsRepo.setEmployeeWorkSchedule({
      employeeId: 'e-ws1',
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      breakDurationMinutes: 30,
      lateToleranceMinutes: 5,
      actor: 'owner',
    });
    assert.equal(set2.ok, true);
    const countRows = await db.query<{ n: number }>(
      `select count(*)::int as n from employee_work_schedules where employee_id = 'e-ws1'`,
    );
    assert.equal(countRows.rows[0].n, 1, 'upsert tidak menggandakan baris jadwal');

    const override = await opsRepo.resolveWorkSchedule('e-ws1');
    assert.deepEqual(override, {
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      breakDurationMinutes: 30,
      lateToleranceMinutes: 5,
    });
    const other = await opsRepo.resolveWorkSchedule('e-ws2');
    assert.deepEqual(other, globalSched, 'karyawan tanpa jadwal khusus memakai jadwal global');
    const unlinked = await opsRepo.resolveWorkSchedule('tidak-ada');
    assert.deepEqual(unlinked, globalSched);

    // 09:06 WIB: e-ws1 (mulai 09:00, toleransi 5) telat 6 mnt; e-ws2 global (mulai 08:00, tol 10) telat 66 mnt
    const ev1 = await opsRepo.recordAttendance({
      employeeId: 'e-ws1',
      eventType: 'clock_in',
      eventAt: '2026-12-27T02:06:00.000Z',
      actor: 'owner',
    });
    assert.equal(ev1.ok, true);
    if (ev1.ok) {
      assert.equal(ev1.attendanceCheck.shiftStartTime, '09:00');
      assert.equal(ev1.attendanceCheck.lateMinutes, 6);
      assert.equal(ev1.attendanceCheck.isLate, true);
    }
    const ev2 = await opsRepo.recordAttendance({
      employeeId: 'e-ws2',
      eventType: 'clock_in',
      eventAt: '2026-12-27T02:06:00.000Z',
      actor: 'owner',
    });
    assert.equal(ev2.ok, true);
    if (ev2.ok) {
      assert.equal(ev2.attendanceCheck.shiftStartTime, '08:00');
      assert.equal(ev2.attendanceCheck.lateMinutes, 66);
      assert.equal(ev2.attendanceCheck.isLate, true);
    }

    const snap = await opsRepo.getHrSnapshot();
    assert.equal(snap.workSchedules.length, 1);
    assert.equal(snap.workSchedules[0].employee_id, 'e-ws1');
    assert.equal(snap.workSchedules[0].shift_end_time, '18:00');

    const cleared = await opsRepo.clearEmployeeWorkSchedule({ employeeId: 'e-ws1', actor: 'owner' });
    assert.equal(cleared.ok, true);
    if (cleared.ok) assert.equal(cleared.cleared, true);
    const clearedAgain = await opsRepo.clearEmployeeWorkSchedule({ employeeId: 'e-ws1', actor: 'owner' });
    assert.equal(clearedAgain.ok, true);
    if (clearedAgain.ok) assert.equal(clearedAgain.cleared, false);
    assert.deepEqual(await opsRepo.resolveWorkSchedule('e-ws1'), globalSched);
    const rowsAfter = await db.query<{ n: number }>('select count(*)::int as n from employee_work_schedules');
    assert.equal(rowsAfter.rows[0].n, 0);
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});
