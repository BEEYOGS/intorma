import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-att-sched-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-att-sched-secret-32-chars!!';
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

test('migrasi 0024 idempoten, mendukung break_start/break_end, dan menolak rollback saat berisi data istirahat', async () => {
  const db = await PGlite.create();
  const m20 = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.sql'), 'utf8');
  const m24 = readFileSync(join(process.cwd(), 'db', 'migrations', '0024-attendance-breaks.sql'), 'utf8');
  const m24Down = readFileSync(join(process.cwd(), 'db', 'migrations', '0024-attendance-breaks.down.sql'), 'utf8');
  try {
    await db.exec(m20);
    await db.exec(m24);
    await db.exec(m24);
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e1','EMP-1','Rani','PKWTT','2026-01-01',3600000)`,
    );
    await db.query(
      `insert into attendance_events (id, employee_id, event_type, event_at, recorded_by)
       values ('b1','e1','break_start',now(),'rani')`,
    );
    await assert.rejects(
      db.query(
        `insert into attendance_events (id, employee_id, event_type, event_at, recorded_by)
         values ('b2','e1','invalid_type',now(),'rani')`,
      ),
    );
    await assert.rejects(db.exec(m24Down), /Rollback 0024 ditolak/);
    await db.exec('ROLLBACK;');
    await db.query(`delete from attendance_events where id = 'b1'`);
    await db.exec(m24Down);
  } finally {
    await db.close();
  }
});

test('jadwal kerja & istirahat editable oleh Owner (validasi, telat/pulang awal, dan siklus istirahat mandiri)', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerSchedulePassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  const publish = async (key: string, value: unknown) => {
    const d = await api('/api/admin/config/draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ key, value, reason: 'Uji jadwal kerja fleksibel' }),
    });
    assert.equal(d.status, 201, `draft ${key}`);
    const p = await api(`/api/admin/config/${encodeURIComponent(d.body.draft.id)}/publish`, {
      method: 'POST',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(p.status, 200, `publish ${key}`);
  };

  // Validasi menolak jam & durasi tidak masuk akal
  assert.equal(
    (await api('/api/admin/config/draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ key: 'hr.shift_start_time', value: '25:99' }),
    })).status,
    400,
  );
  assert.equal(
    (await api('/api/admin/config/draft', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ key: 'hr.break_duration_minutes', value: 300 }),
    })).status,
    400,
  );

  // Set jadwal 09:00–18:00 WIB, istirahat 90 mnt (1.5 jam), toleransi 15 mnt
  await publish('hr.shift_start_time', '09:00');
  await publish('hr.shift_end_time', '18:00');
  await publish('hr.break_duration_minutes', 90);
  await publish('hr.late_tolerance_minutes', 15);

  const empRes = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-SCHED',
      full_name: 'Rani Cetak',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 3_700_000,
    }),
  });
  assert.equal(empRes.status, 201);
  const empId = String(empRes.body.employee.id);

  // Evaluasi terhadap 09:00–18:00 WIB
  const onTime = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_in', eventAt: '2026-12-27T02:12:00.000Z' }), // 09:12 WIB
  });
  assert.equal(onTime.status, 201);
  assert.equal(onTime.body.attendanceCheck.shiftStartTime, '09:00');
  assert.equal(onTime.body.attendanceCheck.isLate, false);

  const late = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_in', eventAt: '2026-12-27T02:20:00.000Z' }), // 09:20 WIB
  });
  assert.equal(late.status, 201);
  assert.equal(late.body.attendanceCheck.lateMinutes, 20);
  assert.equal(late.body.attendanceCheck.isLate, true);

  const earlyOut = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_out', eventAt: '2026-12-27T10:30:00.000Z' }), // 17:30 WIB
  });
  assert.equal(earlyOut.status, 201);
  assert.equal(earlyOut.body.attendanceCheck.earlyLeaveMinutes, 30);
  assert.equal(earlyOut.body.attendanceCheck.isEarlyLeave, true);

  // Siklus istirahat mandiri hari ini
  await api(`/api/admin/ops/hr/employees/${encodeURIComponent(empId)}/link-user`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ username: 'rani-prod' }),
  });
  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const token = signAdminToken('rani-prod');

    assert.equal(
      (await api('/api/admin/ops/me/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventType: 'clock_in' }),
      })).status,
      201,
    );
    assert.equal(
      (await api('/api/admin/ops/me/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventType: 'break_start', note: 'Istirahat siang' }),
      })).status,
      201,
    );
    // Double break_start ditolak 409
    assert.equal(
      (await api('/api/admin/ops/me/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventType: 'break_start' }),
      })).status,
      409,
    );
    assert.equal(
      (await api('/api/admin/ops/me/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventType: 'break_end' }),
      })).status,
      201,
    );
    const snap = await api('/api/admin/ops/me/attendance', { headers: { authorization: `Bearer ${token}` } });
    assert.equal(snap.status, 200);
    assert.equal(snap.body.schedule.breakDurationMinutes, 90);
    assert.equal(snap.body.todaySummary.breakCount, 1);
    assert.equal(snap.body.todayStatus, 'sudah_masuk');

    assert.equal(
      (await api('/api/admin/ops/me/attendance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ eventType: 'clock_out' }),
      })).status,
      201,
    );
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }
});
